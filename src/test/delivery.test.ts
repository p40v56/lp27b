import { createHmac, webcrypto } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  isStopWord,
  readMailEvent,
  readWhatsAppEvents,
  verifyMailSignature,
  verifyWhatsAppSignature,
  whatsappParam,
} from "@/lib/delivery-events";
import {
  manualWhatsApp,
  messagePlan,
  nobodyReason,
  processSend,
  runDueSends,
  type Client,
} from "@/lib/sending";
import {
  handleMailHook,
  handleSendsJob,
  handleWhatsAppCheck,
  handleWhatsAppHook,
} from "@/lib/notifications";
import { readSettings, templateLanguageFor } from "@/lib/wedding-settings";

type Row = Record<string, unknown>;

/**
 * A small stand-in for the database: tables held in memory, with the few
 * filters the sending code uses and the rule that a send never lists the same
 * destination twice.
 */
function fakeDb(tables: Record<string, Row[]>) {
  const from = (name: string) => {
    const filters: ((row: Row) => boolean)[] = [];
    let action: "select" | "update" | "insert" | "delete" = "select";
    let patch: Row = {};
    let inserted: Row[] = [];
    let max = Infinity;
    let one = false;
    let head = false;
    let orderKey = "";
    const rows = () => (tables[name] ??= []);
    const run = () => {
      if (action === "insert") {
        if (
          name === "wedding_deliveries" &&
          inserted.some((r) =>
            rows().some(
              (x) =>
                x["send_id"] === r["send_id"] &&
                x["channel"] === r["channel"] &&
                x["destination"] === r["destination"],
            ),
          )
        )
          return { data: null, error: { message: "duplicate key" } };
        const added = inserted.map((r) => ({
          id: webcrypto.randomUUID(),
          provider_id: null,
          ...r,
        }));
        rows().push(...added);
        return { data: one ? added[0] : added, error: null };
      }
      let hit = rows().filter((r) => filters.every((f) => f(r)));
      if (action === "update") {
        hit.forEach((r) => Object.assign(r, patch));
        return { data: hit.map((r) => ({ ...r })), error: null };
      }
      if (action === "delete") {
        tables[name] = rows().filter((r) => !hit.includes(r));
        return { data: null, error: null };
      }
      if (orderKey)
        hit = [...hit].sort((a, b) => String(a[orderKey]).localeCompare(String(b[orderKey])));
      const count = hit.length;
      hit = hit.slice(0, max);
      if (head) return { data: null, count, error: null };
      return { data: one ? (hit[0] ?? null) : hit.map((r) => ({ ...r })), count, error: null };
    };
    const q = {
      select(_columns?: string, options?: { head?: boolean }) {
        if (options?.head) head = true;
        return q;
      },
      insert(value: Row | Row[]) {
        action = "insert";
        inserted = Array.isArray(value) ? value : [value];
        return q;
      },
      update(value: Row) {
        action = "update";
        patch = value;
        return q;
      },
      delete() {
        action = "delete";
        return q;
      },
      eq(key: string, value: unknown) {
        filters.push((r) => r[key] === value);
        return q;
      },
      in(key: string, values: unknown[]) {
        filters.push((r) => values.includes(r[key]));
        return q;
      },
      is(key: string, value: unknown) {
        filters.push((r) => (r[key] ?? null) === value);
        return q;
      },
      not(key: string, _operator: string, value: unknown) {
        filters.push((r) => (r[key] ?? null) !== value);
        return q;
      },
      lte(key: string, value: string) {
        filters.push((r) => typeof r[key] === "string" && (r[key] as string) <= value);
        return q;
      },
      order(key: string) {
        orderKey = key;
        return q;
      },
      limit(count: number) {
        max = count;
        return q;
      },
      single() {
        one = true;
        return q;
      },
      then<T>(resolve: (value: ReturnType<typeof run>) => T, reject?: (reason: unknown) => T) {
        return Promise.resolve(run()).then(resolve, reject);
      },
    };
    return q;
  };
  return { from } as unknown as Client;
}

const mailSecret = `whsec_${Buffer.from("un secret de test").toString("base64")}`;
function signedMail(body: string, at = Date.now()) {
  const timestamp = String(Math.floor(at / 1000));
  const signature = createHmac("sha256", Buffer.from("un secret de test"))
    .update(`msg_1.${timestamp}.${body}`)
    .digest("base64");
  return { id: "msg_1", timestamp, signature: `v1,${signature}` };
}
const signedWhatsApp = (body: string, secret = "secret-app") =>
  `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;

const secrets = [
  "LOVABLE_API_KEY",
  "RESEND_API_KEY",
  "RESEND_WEBHOOK_SECRET",
  "WHATSAPP_TOKEN",
  "WHATSAPP_PHONE_NUMBER_ID",
  "WHATSAPP_API_VERSION",
  "WHATSAPP_APP_SECRET",
  "WHATSAPP_VERIFY_TOKEN",
];

beforeEach(() => {
  // The test page's own crypto has no signing; the server's has.
  if (!globalThis.crypto?.subtle) vi.stubGlobal("crypto", webcrypto);
  for (const name of secrets) delete process.env[name];
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Proof of who is calling", () => {
  it("accepts a notification signed by the mail service, and only that", async () => {
    const body = JSON.stringify({ type: "email.delivered", data: { email_id: "re_1" } });
    const good = signedMail(body);
    const check = (change: Partial<Parameters<typeof verifyMailSignature>[0]>) =>
      verifyMailSignature({ secret: mailSecret, ...good, body, ...change });
    expect(await check({})).toBe(true);
    // Several signatures may be listed: one good one is enough.
    expect(await check({ signature: `v1,AAAA ${good.signature}` })).toBe(true);
    expect(await check({ body: `${body} ` })).toBe(false);
    expect(await check({ id: "msg_2" })).toBe(false);
    expect(await check({ secret: `whsec_${Buffer.from("autre").toString("base64")}` })).toBe(false);
    expect(await check({ signature: null })).toBe(false);
    expect(await check({ signature: "v1," })).toBe(false);
    expect(await check({ secret: "" })).toBe(false);
  });

  it("refuses a signed notification that is more than five minutes old", async () => {
    const body = "{}";
    const old = signedMail(body, Date.now() - 6 * 60_000);
    expect(await verifyMailSignature({ secret: mailSecret, ...old, body })).toBe(false);
    const recent = signedMail(body, Date.now() - 4 * 60_000);
    expect(await verifyMailSignature({ secret: mailSecret, ...recent, body })).toBe(true);
  });

  it("accepts a notification signed by WhatsApp with the application's secret", async () => {
    const body = '{"object":"whatsapp_business_account"}';
    const signature = signedWhatsApp(body);
    expect(await verifyWhatsAppSignature({ secret: "secret-app", signature, body })).toBe(true);
    expect(await verifyWhatsAppSignature({ secret: "secret-app", signature, body: "{}" })).toBe(
      false,
    );
    expect(await verifyWhatsAppSignature({ secret: "autre", signature, body })).toBe(false);
    expect(await verifyWhatsAppSignature({ secret: "secret-app", signature: null, body })).toBe(
      false,
    );
    expect(
      await verifyWhatsAppSignature({ secret: "secret-app", signature: "sha256=zz", body }),
    ).toBe(false);
  });
});

describe("What a notification says", () => {
  it("reads the fate of an e-mail", () => {
    const event = (type: string, extra: Row = {}) =>
      readMailEvent({ type, data: { email_id: "re_1", ...extra } });
    expect(event("email.delivered")).toEqual({
      providerId: "re_1",
      status: "delivered",
      reason: null,
      from: ["sent"],
    });
    expect(event("email.bounced", { bounce: { message: "Boîte inexistante" } })).toMatchObject({
      status: "failed",
      reason: "Rejeté par la messagerie du destinataire : Boîte inexistante",
      from: ["sent", "delivered"],
    });
    expect(event("email.delivery_delayed")).toMatchObject({ status: "sent", from: ["sent"] });
    expect(event("email.complained")).toMatchObject({
      status: "delivered",
      reason: "Signalé comme indésirable par le destinataire",
    });
    // Opened, clicked, sent: nothing to change here.
    expect(event("email.opened")).toBeNull();
    expect(event("email.sent")).toBeNull();
    expect(readMailEvent({ type: "email.delivered", data: {} })).toBeNull();
    expect(readMailEvent("n’importe quoi")).toBeNull();
  });

  it("reads the fate of WhatsApp messages and the replies that ask to stop", () => {
    const payload = {
      object: "whatsapp_business_account",
      entry: [
        {
          changes: [
            {
              value: {
                statuses: [
                  { id: "wamid.1", status: "sent" },
                  { id: "wamid.1", status: "delivered" },
                  { id: "wamid.2", status: "read" },
                  {
                    id: "wamid.3",
                    status: "failed",
                    errors: [
                      {
                        code: 131026,
                        title: "Message undeliverable",
                        error_data: { details: "Numéro sans WhatsApp" },
                      },
                    ],
                  },
                ],
                messages: [
                  { from: "33611111111", type: "text", text: { body: " Stop. " } },
                  { from: "33622222222", type: "text", text: { body: "Merci beaucoup" } },
                ],
              },
            },
          ],
        },
      ],
    };
    const { changes, stops } = readWhatsAppEvents(payload);
    expect(changes).toEqual([
      { providerId: "wamid.1", status: "delivered", reason: null, from: ["sent"] },
      { providerId: "wamid.2", status: "delivered", reason: null, from: ["sent"] },
      {
        providerId: "wamid.3",
        status: "failed",
        reason: "Refusé par WhatsApp : Message undeliverable · Numéro sans WhatsApp : code 131026",
        from: ["sent", "delivered"],
      },
    ]);
    expect(stops).toEqual(["33611111111"]);
    expect(readWhatsAppEvents(null)).toEqual({ changes: [], stops: [] });
  });

  it("recognises STOP however it is typed, and nothing else", () => {
    for (const word of ["STOP", "stop", " Stop! ", "Arrêt", "ARRET", "unsubscribe", "توقف"])
      expect(isStopWord(word)).toBe(true);
    for (const word of ["", "Non stop", "Stop it please", "Merci"])
      expect(isStopWord(word)).toBe(false);
  });

  it("writes a text the way a WhatsApp template variable accepts it", () => {
    expect(whatsappParam("Bonjour,\n\nà  samedi\t!     Bises ")).toBe("Bonjour, à samedi ! Bises");
    const long = whatsappParam("a".repeat(900));
    expect(long).toHaveLength(700);
    expect(long.endsWith("…")).toBe(true);
  });

  it("picks the template language of the reader, else the site's default", () => {
    const settings = readSettings({
      whatsapp_template: "message_des_maries",
      whatsapp_languages: { fr: "fr", en: "en_US", ar: "", "ar-Latn": "" },
      default_language: "en",
    });
    expect(settings.whatsappTemplate).toBe("message_des_maries");
    expect(templateLanguageFor(settings, "fr")).toBe("fr");
    expect(templateLanguageFor(settings, "ar")).toBe("en_US");
    expect(readSettings({ whatsapp_template: "Nom Invalide" }).whatsappTemplate).toBe("");
    expect(readSettings({}).whatsappLanguages).toEqual({
      fr: "fr",
      en: "en",
      ar: "ar",
      "ar-Latn": "",
    });
    expect(readSettings({}).whatsappEnabled).toBe(false);
  });
});

const groupId = "g1";
const ready = {
  sender_email: "mariage@lp27.fr",
  sender_verified: true,
  sending_enabled: true,
  couple_names: "A & B",
  whatsapp_template: "message_des_maries",
  whatsapp_verified: true,
  whatsapp_enabled: true,
  site_origin: "https://lp27.fr",
};
function connect() {
  process.env["LOVABLE_API_KEY"] = "cle";
  process.env["RESEND_API_KEY"] = "cle";
  process.env["WHATSAPP_TOKEN"] = "jeton";
  process.env["WHATSAPP_PHONE_NUMBER_ID"] = "1234567890";
}
function world(extra: Record<string, Row[]> = {}, settings: Row = ready) {
  return {
    wedding_settings: [{ id: true, values: settings }],
    invitation_groups: [{ id: groupId, preferred_language: "en" }],
    invitation_recipients: [
      {
        id: "r1",
        group_id: groupId,
        sign_in_email: "camille@example.com",
        preferred_language: "fr",
        revoked_at: null,
      },
    ],
    wedding_contacts: [
      {
        id: "c1",
        group_id: groupId,
        channel: "email",
        destination: "a@example.com",
        consent_at: "2026-01-01T00:00:00Z",
        opted_out: false,
      },
      {
        id: "c2",
        group_id: groupId,
        channel: "whatsapp",
        destination: "+33611111111",
        consent_at: "2026-01-01T00:00:00Z",
        opted_out: false,
      },
      {
        id: "c3",
        group_id: groupId,
        channel: "whatsapp",
        destination: "+33622222222",
        consent_at: null,
        opted_out: false,
      },
    ],
    wedding_guests: [{ id: "p1", name: "Camille", group_id: groupId }],
    event_eligibility: [{ guest_id: "p1", event_id: "e1" }],
    wedding_responses: [],
    wedding_plus_ones: [],
    wedding_events: [{ id: "e1", name: { fr: "Dîner" }, published: true }],
    wedding_sends: [],
    wedding_deliveries: [],
    ...extra,
  } as Record<string, Row[]>;
}
const announcement = {
  groups: [groupId],
  subject: "Nouvelles",
  body: "Bonjour,\n\nle programme est en ligne.",
  channels: ["email", "whatsapp"] as ("email" | "whatsapp")[],
  kind: "announcement" as const,
};

/** Answers for the two services: every call is kept, in order. */
function services(
  whatsapp: () => Response = () => Response.json({ messages: [{ id: "wamid.1" }] }),
) {
  const sent: { url: string; body: Row }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: { body: string }) => {
      sent.push({ url, body: JSON.parse(init.body) as Row });
      return url.includes("graph.facebook.com") ? whatsapp() : Response.json({ id: "re_1" });
    }),
  );
  // No waiting between two messages in a test.
  vi.spyOn(globalThis, "setTimeout").mockImplementation(((run: () => void) => {
    run();
    return 0;
  }) as unknown as typeof setTimeout);
  return sent;
}

describe("Who a message goes to", () => {
  it("queues WhatsApp numbers that agreed when automatic sending is on, by hand otherwise", async () => {
    const auto = await messagePlan(fakeDb(world()), announcement, true);
    expect(auto).toEqual([
      {
        channel: "email",
        destination: "a@example.com",
        status: "queued",
        manual: false,
        reason: "",
      },
      {
        channel: "whatsapp",
        destination: "+33611111111",
        status: "queued",
        manual: false,
        reason: "",
      },
      {
        channel: "whatsapp",
        destination: "+33622222222",
        status: "skipped",
        manual: false,
        reason: "Accord absent",
      },
    ]);
    const byHand = await messagePlan(fakeDb(world()), announcement, false);
    expect(byHand[1]).toEqual({
      channel: "whatsapp",
      destination: "+33611111111",
      status: "skipped",
      manual: true,
      reason: manualWhatsApp,
    });
  });

  it("reminds, by e-mail and by WhatsApp, only groups that still owe an answer", async () => {
    const reminder = { ...announcement, kind: "reminder" as const };
    const plan = await messagePlan(fakeDb(world()), reminder, true);
    expect(plan.map((d) => [d.channel, d.destination, d.status, d.reason])).toEqual([
      ["email", "camille@example.com", "queued", "Manque : Camille (Dîner)"],
      ["whatsapp", "+33611111111", "queued", "Manque : Camille (Dîner)"],
      ["whatsapp", "+33622222222", "skipped", "Accord absent · Manque : Camille (Dîner)"],
    ]);
    const answered = world({
      wedding_responses: [{ guest_id: "p1", event_id: "e1", attending: true, group_id: groupId }],
    });
    expect(await messagePlan(fakeDb(answered), reminder, true)).toEqual([]);
  });

  it("sends an invitation, with its personal link, to the sign-in address only", async () => {
    const plan = await messagePlan(fakeDb(world()), { ...announcement, kind: "invitation" }, true);
    expect(plan.map((d) => [d.channel, d.destination])).toEqual([["email", "camille@example.com"]]);
  });
});

describe("Sending what is waiting", () => {
  const queued = (rows: Row[]) =>
    world({
      wedding_sends: [
        {
          id: "s1",
          subject: "Nouvelles",
          body: announcement.body,
          kind: "announcement",
          group_ids: [groupId],
          channels: ["email", "whatsapp"],
          dry_run: false,
          scheduled_at: null,
        },
      ],
      wedding_deliveries: rows.map((row, index) => ({
        id: `d${index + 1}`,
        send_id: "s1",
        status: "queued",
        reason: null,
        provider_id: null,
        ...row,
      })),
    });

  it("sends e-mails and WhatsApp messages, and keeps each service's reference", async () => {
    connect();
    const sent = services();
    const tables = queued([
      { channel: "email", destination: "a@example.com" },
      { channel: "whatsapp", destination: "+33611111111" },
    ]);
    const step = await processSend(fakeDb(tables), "s1", "https://lp27.fr");
    expect(step).toEqual({ sent: 2, failed: 0, slowed: false, remaining: 0, blocked: "" });
    expect(tables["wedding_deliveries"]).toMatchObject([
      { status: "sent", provider_id: "re_1", reason: null },
      { status: "sent", provider_id: "wamid.1", reason: null },
    ]);
    const [mail, chat] = sent;
    expect(mail?.url).toBe("https://connector-gateway.lovable.dev/resend/emails");
    expect(mail?.body).toMatchObject({ from: "A & B <mariage@lp27.fr>", to: ["a@example.com"] });
    // WhatsApp: the approved template, in the group's language, text on one line, then the link.
    expect(chat?.url).toBe("https://graph.facebook.com/1234567890/messages");
    expect(chat?.body).toEqual({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: "+33611111111",
      type: "template",
      template: {
        name: "message_des_maries",
        language: { code: "en" },
        components: [
          {
            type: "body",
            parameters: [
              { type: "text", text: "Bonjour, le programme est en ligne." },
              { type: "text", text: "https://lp27.fr/" },
            ],
          },
        ],
      },
    });
  });

  it("uses the chosen version of Meta's address when one is set", async () => {
    connect();
    process.env["WHATSAPP_API_VERSION"] = "v25.0";
    const sent = services();
    await processSend(
      fakeDb(queued([{ channel: "whatsapp", destination: "+33611111111" }])),
      "s1",
      "https://lp27.fr",
    );
    expect(sent[0]?.url).toBe("https://graph.facebook.com/v25.0/1234567890/messages");
  });

  it("writes to nobody who withdrew their agreement since the message was prepared", async () => {
    connect();
    const sent = services();
    const tables = queued([{ channel: "whatsapp", destination: "+33611111111" }]);
    (tables["wedding_contacts"]?.[1] as Row)["opted_out"] = true;
    const step = await processSend(fakeDb(tables), "s1", "https://lp27.fr");
    expect(step).toMatchObject({ sent: 0, failed: 0, remaining: 0 });
    expect(tables["wedding_deliveries"]?.[0]).toMatchObject({
      status: "skipped",
      reason: "Désinscrit",
    });
    expect(sent).toHaveLength(0);
  });

  it("keeps a message waiting when WhatsApp asks to slow down", async () => {
    connect();
    services(() =>
      Response.json({ error: { message: "Rate limit hit", code: 130429 } }, { status: 400 }),
    );
    const tables = queued([
      { channel: "whatsapp", destination: "+33611111111", reason: "Manque : Camille (Dîner)" },
    ]);
    const step = await processSend(fakeDb(tables), "s1", "https://lp27.fr");
    expect(step).toMatchObject({ sent: 0, failed: 0, slowed: true, remaining: 1 });
    expect(tables["wedding_deliveries"]?.[0]).toMatchObject({
      status: "queued",
      reason: "Manque : Camille (Dîner)",
    });
  });

  it("shows WhatsApp's own reason when a message is refused", async () => {
    connect();
    services(() =>
      Response.json(
        {
          error: {
            message: "(#132001) Template name does not exist in the translation",
            code: 132001,
            error_data: { details: "template name (message_des_maries) does not exist in en" },
          },
        },
        { status: 404 },
      ),
    );
    const tables = queued([{ channel: "whatsapp", destination: "+33611111111" }]);
    const step = await processSend(fakeDb(tables), "s1", "https://lp27.fr");
    expect(step).toMatchObject({ sent: 0, failed: 1, remaining: 0 });
    expect(tables["wedding_deliveries"]?.[0]).toMatchObject({ status: "failed" });
    expect(String(tables["wedding_deliveries"]?.[0]?.["reason"])).toContain(
      "Refusé par WhatsApp (code 132001)",
    );
  });

  it("sends the e-mails and leaves WhatsApp waiting, with the reason, when WhatsApp is switched off", async () => {
    connect();
    const sent = services();
    const tables = queued([
      { channel: "email", destination: "a@example.com" },
      { channel: "whatsapp", destination: "+33611111111" },
    ]);
    (tables["wedding_settings"]?.[0] as Row)["values"] = { ...ready, whatsapp_enabled: false };
    const step = await processSend(fakeDb(tables), "s1", "https://lp27.fr");
    expect(step).toEqual({
      sent: 1,
      failed: 0,
      slowed: false,
      remaining: 0,
      blocked: "L’envoi WhatsApp automatique est désactivé.",
    });
    expect(sent).toHaveLength(1);
    expect(tables["wedding_deliveries"]?.[1]).toMatchObject({ status: "queued" });
  });

  it("never sends the same message twice when two runs overlap", async () => {
    connect();
    const sent = services();
    const tables = queued([{ channel: "email", destination: "a@example.com" }]);
    const db = fakeDb(tables);
    const [first, second] = await Promise.all([
      processSend(db, "s1", "https://lp27.fr"),
      processSend(db, "s1", "https://lp27.fr"),
    ]);
    expect(first.sent + second.sent).toBe(1);
    expect(sent).toHaveLength(1);
  });
});

describe("Messages programmed for later", () => {
  const programmed = (at: string, kind = "reminder") => ({
    id: at < new Date().toISOString() ? "due" : "later",
    subject: "Rappel",
    body: "Pensez à répondre.",
    kind,
    group_ids: [groupId],
    channels: ["email", "whatsapp"],
    dry_run: false,
    scheduled_at: at,
  });
  const past = new Date(Date.now() - 60_000).toISOString();
  const future = new Date(Date.now() + 86_400_000).toISOString();

  it("works out the recipients when the time has come, sends, and leaves later messages alone", async () => {
    connect();
    const sent = services();
    const tables = world({ wedding_sends: [programmed(past), programmed(future)] });
    const db = fakeDb(tables);
    const run = await runDueSends(db, "https://autre.example");
    expect(run).toEqual({ planned: 1, sent: 2, failed: 0, remaining: 0 });
    expect(
      tables["wedding_deliveries"]?.map((d) => [d["send_id"], d["channel"], d["status"]]),
    ).toEqual([
      ["due", "email", "sent"],
      ["due", "whatsapp", "sent"],
      ["due", "whatsapp", "skipped"],
    ]);
    // Links use the site's own address kept in the settings, and the reminder names what is missing.
    expect(String(sent[0]?.body["html"])).toContain('href="https://lp27.fr/"');
    expect(String(sent[0]?.body["html"])).toContain("Camille (Dîner)");
    expect(JSON.stringify(sent[1]?.body)).toContain(
      "Pensez à répondre. We are still waiting for the reply of: Camille (Dîner)",
    );
    // A second run finds nothing new to do.
    expect(await runDueSends(db, "https://autre.example")).toEqual({
      planned: 0,
      sent: 0,
      failed: 0,
      remaining: 0,
    });
    expect(sent).toHaveLength(2);
  });

  it("notes that nobody was left to remind", async () => {
    connect();
    services();
    const tables = world({
      wedding_sends: [programmed(past)],
      wedding_responses: [{ guest_id: "p1", event_id: "e1", attending: false, group_id: groupId }],
    });
    const run = await runDueSends(fakeDb(tables), "https://lp27.fr");
    expect(run).toEqual({ planned: 1, sent: 0, failed: 0, remaining: 0 });
    expect(tables["wedding_deliveries"]).toMatchObject([
      { send_id: "due", status: "skipped", reason: nobodyReason },
    ]);
  });

  it("carries on a send that was left waiting, a few messages per run", async () => {
    connect();
    const sent = services();
    const tables = world({
      wedding_sends: [{ ...programmed(past, "announcement"), scheduled_at: null, id: "s1" }],
      wedding_contacts: Array.from({ length: 7 }, (_, index) => ({
        id: `c${index}`,
        group_id: groupId,
        channel: "email",
        destination: `invite${index}@example.com`,
        consent_at: null,
        opted_out: false,
      })),
      wedding_deliveries: Array.from({ length: 7 }, (_, index) => ({
        id: `d${index}`,
        send_id: "s1",
        channel: "email",
        destination: `invite${index}@example.com`,
        status: "queued",
        reason: null,
        provider_id: null,
      })),
    });
    const db = fakeDb(tables);
    expect(await runDueSends(db, "https://lp27.fr")).toEqual({
      planned: 0,
      sent: 5,
      failed: 0,
      remaining: 2,
    });
    expect(await runDueSends(db, "https://lp27.fr")).toMatchObject({ sent: 2, remaining: 0 });
    expect(sent).toHaveLength(7);
  });
});

describe("The addresses the services call", () => {
  const access = (tables: Record<string, Row[]>) => async () => fakeDb(tables);
  const delivery = (extra: Row) => ({
    id: "d1",
    send_id: "s1",
    channel: "email",
    destination: "a@example.com",
    status: "sent",
    reason: null,
    provider_id: "re_1",
    ...extra,
  });
  const mailRequest = (payload: Row, sign = true) => {
    const body = JSON.stringify(payload);
    const proof = signedMail(body);
    return new Request("https://lp27.fr/api/public/hooks/resend", {
      method: "POST",
      body,
      headers: sign
        ? {
            "svix-id": proof.id,
            "svix-timestamp": proof.timestamp,
            "svix-signature": proof.signature,
          }
        : {},
    });
  };

  it("marks an e-mail as received, then as rejected, and never goes backwards", async () => {
    process.env["RESEND_WEBHOOK_SECRET"] = mailSecret;
    const tables = { wedding_deliveries: [delivery({})] };
    const delivered = { type: "email.delivered", data: { email_id: "re_1" } };
    expect((await handleMailHook(mailRequest(delivered), access(tables))).status).toBe(200);
    expect(tables.wedding_deliveries[0]).toMatchObject({ status: "delivered", reason: null });
    const bounced = {
      type: "email.bounced",
      data: { email_id: "re_1", bounce: { message: "Boîte pleine" } },
    };
    await handleMailHook(mailRequest(bounced), access(tables));
    expect(tables.wedding_deliveries[0]).toMatchObject({
      status: "failed",
      reason: "Rejeté par la messagerie du destinataire : Boîte pleine",
    });
    // The same "delivered" notification arriving again, late, changes nothing.
    await handleMailHook(mailRequest(delivered), access(tables));
    expect(tables.wedding_deliveries[0]).toMatchObject({ status: "failed" });
  });

  it("refuses an unsigned notification without touching the database", async () => {
    const reach = vi.fn();
    const request = () =>
      mailRequest({ type: "email.delivered", data: { email_id: "re_1" } }, false);
    expect((await handleMailHook(request(), reach)).status).toBe(503);
    process.env["RESEND_WEBHOOK_SECRET"] = mailSecret;
    expect((await handleMailHook(request(), reach)).status).toBe(401);
    expect(reach).not.toHaveBeenCalled();
  });

  it("answers WhatsApp's check of the address only with the chosen word", async () => {
    const check = (token: string) =>
      handleWhatsAppCheck(
        new Request(
          `https://lp27.fr/api/public/hooks/whatsapp?hub.mode=subscribe&hub.verify_token=${token}&hub.challenge=4242`,
        ),
      );
    expect(check("mot").status).toBe(403);
    process.env["WHATSAPP_VERIFY_TOKEN"] = "mot";
    const good = check("mot");
    expect(good.status).toBe(200);
    expect(await good.text()).toBe("4242");
    expect(check("autre").status).toBe(403);
  });

  it("marks a WhatsApp message as received and stops writing to a number that answered STOP", async () => {
    process.env["WHATSAPP_APP_SECRET"] = "secret-app";
    const tables = {
      wedding_deliveries: [
        delivery({ channel: "whatsapp", destination: "+33611111111", provider_id: "wamid.1" }),
      ],
      wedding_contacts: [
        { id: "c2", channel: "whatsapp", destination: "+33611111111", opted_out: false },
        { id: "c4", channel: "whatsapp", destination: "+33633333333", opted_out: false },
      ],
    };
    const body = JSON.stringify({
      entry: [
        {
          changes: [
            {
              value: {
                statuses: [{ id: "wamid.1", status: "read" }],
                messages: [{ from: "33611111111", type: "text", text: { body: "STOP" } }],
              },
            },
          ],
        },
      ],
    });
    const request = (signature: string) =>
      new Request("https://lp27.fr/api/public/hooks/whatsapp", {
        method: "POST",
        body,
        headers: { "x-hub-signature-256": signature },
      });
    expect((await handleWhatsAppHook(request("sha256=00"), access(tables))).status).toBe(401);
    expect(tables.wedding_deliveries[0]).toMatchObject({ status: "sent" });
    expect((await handleWhatsAppHook(request(signedWhatsApp(body)), access(tables))).status).toBe(
      200,
    );
    expect(tables.wedding_deliveries[0]).toMatchObject({ status: "delivered" });
    expect(tables.wedding_contacts.map((c) => c.opted_out)).toEqual([true, false]);
  });

  it("runs the scheduled job only for a caller the scheduler's check lets through", async () => {
    const reach = vi.fn();
    const request = new Request("https://lp27.fr/api/public/jobs/sends", { method: "POST" });
    const refused = await handleSendsJob(
      request,
      reach,
      async () => new Response("Unauthorized", { status: 401 }),
    );
    expect(refused.status).toBe(401);
    expect(reach).not.toHaveBeenCalled();
    const accepted = await handleSendsJob(request, access(world()), async () => null);
    expect(accepted.status).toBe(200);
    expect(await accepted.json()).toEqual({ planned: 0, sent: 0, failed: 0, remaining: 0 });
  });
});
