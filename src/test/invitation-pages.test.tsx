import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { PrivateInvitation } from "@/components/guest-invitation";
import { SettingsManager } from "@/components/admin-settings";
import type { InvitationData, ManagementData } from "@/lib/wedding.functions";

const calls = vi.hoisted(() => ({ navigate: vi.fn(), details: vi.fn() }));
vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => calls.navigate,
  Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: {} } }));
vi.mock("@/lib/spotify.functions", () => ({ spotifyTrackSearch: vi.fn() }));
vi.mock("@/lib/wedding.functions", () => ({
  guestInvitation: vi.fn(),
  updateGuestDetails: calls.details,
  saveGuestContact: vi.fn(),
  saveGuestResponse: vi.fn(),
  savePlusOne: vi.fn(),
  uploadWeddingPhoto: vi.fn(),
  saveGroupMessage: vi.fn(),
  shareMemoryNote: vi.fn(),
  requestGuestCode: vi.fn(),
}));

const group = "10000000-0000-4000-8000-000000000001";
const invitation = {
  viewerId: "viewer",
  postcardUrl: "",
  recipient: {
    id: "r",
    group_id: group,
    name: "Camille",
    preferred_language: "fr",
    sign_in_email: "c@example.com",
  },
  group: {
    id: group,
    display_name: "Famille Exemple",
    preferred_language: "fr",
    plus_one_slots: 0,
  },
  guests: [],
  events: [],
  eligibility: [],
  responses: [],
  songs: [],
  contacts: [],
  slots: [],
  sections: [],
  tables: [],
  seats: [],
  photos: [],
<<<<<<< HEAD
  programme: [],
  groupMessage: "",
  noMealEvents: [],
=======
>>>>>>> 1880263a1618cbcf1ed8d5c7bb463499eab9a333
  settings: {
    seatingPublished: false,
    seatingDate: "",
    weddingDay: false,
    defaultLanguage: "fr",
    coupleNames: "A & B",
    weddingDate: "2030-06-24",
    weddingVenue: "Somewhere",
    rsvpDeadline: "2030-12-30",
    songCutoff: "",
    mealOptions: [],
    songRequired: false,
    rsvpOpen: true,
  },
} as unknown as InvitationData;

function page(children: ReactNode) {
  return render(<QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>);
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Private invitation card", () => {
  it("is a single card with the language row and nothing above or below it", () => {
    const { container } = page(<PrivateInvitation data={invitation} view="card" />);
    expect(container.querySelector("header")).toBeNull();
    expect(container.querySelector("footer")).toBeNull();
    expect(container.querySelectorAll(".invitation-card")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "English" })).toBeInTheDocument();
    expect(screen.queryByText(/invitation officielle/i)).toBeNull();
    expect(screen.queryByText("Qui sera de la fête ?")).toBeNull();
  });

  it("keeps the deadline date together so the year never drops to its own line", () => {
    const { container } = page(<PrivateInvitation data={invitation} view="card" />);
    expect(container.querySelector(".postcard-deadline")?.textContent).toBe(
      "Merci de confirmer votre présence avant le 30\u00A0décembre\u00A02030.",
    );
  });

  it("opens the reply on its own page", () => {
    page(<PrivateInvitation data={invitation} view="card" />);
    fireEvent.click(screen.getByRole("button", { name: "Répondre à l’invitation" }));
    expect(calls.navigate).toHaveBeenCalledWith({ to: "/reponse" });
  });

  it("shows the reply form in the same framed card, with the way back", () => {
    const { container } = page(<PrivateInvitation data={invitation} view="space" />);
    expect(container.querySelectorAll(".invitation-card-wide")).toHaveLength(1);
    expect(screen.getByText("Qui sera de la fête ?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Le faire-part" }));
    expect(calls.navigate).toHaveBeenCalledWith({ to: "/invitation" });
  });

  it("saves the language a guest picks", async () => {
    calls.details.mockResolvedValue({ saved: true });
    page(<PrivateInvitation data={invitation} view="card" />);
    fireEvent.click(screen.getByRole("button", { name: "English" }));
    expect(screen.getByRole("button", { name: "RSVP" })).toBeInTheDocument();
    await waitFor(() =>
      expect(calls.details).toHaveBeenCalledWith({
        data: { kind: "language", groupId: group, locale: "en" },
      }),
    );
  });
});

describe("Dishes in the settings", () => {
  const management = { settings: {} } as unknown as ManagementData;

  it("adds dishes one by one and accepts a long menu line", async () => {
    const act = vi.fn().mockResolvedValue(true);
    const long =
      "Filet de bar rôti, écrasé de pommes de terre à l’huile d’olive, légumes de saison glacés et beurre blanc au citron confit";
    expect(long.length).toBeGreaterThan(80);
    page(<SettingsManager data={management} act={act} busy={false} />);
    fireEvent.click(screen.getByRole("button", { name: "Ajouter un plat" }));
    fireEvent.change(screen.getByLabelText("Plat 1"), { target: { value: long } });
    fireEvent.click(screen.getByRole("button", { name: "Ajouter un plat" }));
    fireEvent.change(screen.getByLabelText("Plat 2"), { target: { value: "Risotto aux cèpes" } });
    fireEvent.click(screen.getByRole("button", { name: "Ajouter un plat" }));
    fireEvent.click(screen.getByRole("button", { name: "Retirer le plat 3" }));
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer les réglages" }));
    await waitFor(() => expect(act).toHaveBeenCalledOnce());
    expect(act.mock.calls[0]?.[0].values.mealOptions).toEqual([long, "Risotto aux cèpes"]);
  });
});
