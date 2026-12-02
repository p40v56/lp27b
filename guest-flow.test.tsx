import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { GroupRsvp } from "@/components/group-rsvp";
import { Seating } from "@/components/seating-plan";
import { PrivatePostcard } from "@/components/private-postcard";
import type { InvitationData } from "@/lib/wedding.functions";

const calls = vi.hoisted(() => ({
  contact: vi.fn(),
  response: vi.fn(),
  plusOne: vi.fn(),
  details: vi.fn(),
  search: vi.fn(),
}));
vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/wedding.functions", () => ({
  saveGuestContact: calls.contact,
  saveGuestResponse: calls.response,
  savePlusOne: calls.plusOne,
  updateGuestDetails: calls.details,
}));
vi.mock("@/lib/spotify.functions", () => ({ spotifyTrackSearch: calls.search }));

const group = "10000000-0000-4000-8000-000000000001";
const camille = "20000000-0000-4000-8000-000000000001";
const alex = "20000000-0000-4000-8000-000000000002";
const wedding = "30000000-0000-4000-8000-000000000001";

function invitation(
  overrides: Record<string, unknown> = {},
  settings: Record<string, unknown> = {},
) {
  const guest = (id: string, name: string) => ({
    id,
    group_id: group,
    name,
    is_plus_one: false,
    first_name: name.split(" ")[0],
    last_name: "Exemple",
    email: `${name.split(" ")[0]?.toLowerCase()}@example.com`,
    whatsapp: "",
  });
  return {
    viewerId: "viewer",
    postcardUrl: "",
    recipient: null,
    group: {
      id: group,
      display_name: "Famille Exemple",
      preferred_language: "en",
      plus_one_slots: 0,
    },
    guests: [guest(camille, "Camille Exemple"), guest(alex, "Alex Exemple")],
    events: [
      {
        id: wedding,
        name: { en: "Wedding" },
        venue: {},
        starts_at: null,
        time_zone: null,
        published: true,
      },
    ],
    eligibility: [
      { guest_id: camille, event_id: wedding },
      { guest_id: alex, event_id: wedding },
    ],
    responses: [],
    songs: [],
    contacts: [],
    slots: [],
    sections: [],
    tables: [],
    seats: [],
    photos: [],
    settings: {
      seatingPublished: true,
      seatingDate: "",
      weddingDay: false,
      defaultLanguage: "fr",
      coupleNames: "",
      weddingDate: "",
      weddingVenue: "",
      rsvpDeadline: "",
      songCutoff: "",
      mealOptions: [],
      songRequired: false,
      rsvpOpen: true,
      ...settings,
    },
    ...overrides,
  } as unknown as InvitationData;
}

function page(children: ReactNode) {
  return render(<QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>);
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Reply with the song promise", () => {
  const promise = /And I promise to dance if you play this song/;

  it("asks for a song only once a guest is marked as attending", () => {
    page(<GroupRsvp data={invitation()} locale="en" />);
    expect(screen.queryByText(promise)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "I won't attend — Alex Exemple" }));
    expect(screen.queryByText(promise)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "I will attend — Camille Exemple" }));
    expect(screen.getAllByText(promise)).toHaveLength(1);
  });

  it("searches as the guest types and saves the chosen track with its cover", async () => {
    calls.search.mockResolvedValue({
      available: true,
      error: "",
      results: [
        {
          id: "track1",
          title: "Dancing Queen",
          artist: "ABBA",
          album: "Arrival",
          url: "https://open.spotify.com/track/track1",
          cover: "https://i.scdn.co/image/cover",
        },
      ],
    });
    calls.details.mockResolvedValue({ saved: true });
    page(<GroupRsvp data={invitation()} locale="en" />);
    fireEvent.click(screen.getByRole("button", { name: "I will attend — Camille Exemple" }));
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "dancing" } });
    await waitFor(() => expect(calls.search).toHaveBeenCalledWith({ data: { query: "dancing" } }));
    fireEvent.click(await screen.findByRole("button", { name: "Add this song — Dancing Queen" }));
    await waitFor(() =>
      expect(calls.details).toHaveBeenCalledWith({
        data: {
          kind: "song",
          groupId: group,
          guestId: camille,
          title: "Dancing Queen",
          artist: "ABBA",
          trackUrl: "https://open.spotify.com/track/track1",
          trackId: "track1",
          coverUrl: "https://i.scdn.co/image/cover",
        },
      }),
    );
  });

  it("still accepts a typed song when the catalogue search is unavailable", async () => {
    calls.search.mockResolvedValue({ available: false, error: "", results: [] });
    calls.details.mockResolvedValue({ saved: true });
    page(<GroupRsvp data={invitation()} locale="en" />);
    fireEvent.click(screen.getByRole("button", { name: "I will attend — Camille Exemple" }));
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "ya" } });
    fireEvent.change(await screen.findByLabelText("Title"), { target: { value: "Ya Rayah" } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    await waitFor(() =>
      expect(calls.details).toHaveBeenCalledWith({
        data: { kind: "song", groupId: group, guestId: camille, title: "Ya Rayah", artist: "" },
      }),
    );
  });

  it("requires an answer for every invited event before saving", () => {
    page(<GroupRsvp data={invitation()} locale="en" />);
    fireEvent.click(screen.getAllByRole("button", { name: "Save my reply" })[0] as HTMLElement);
    expect(screen.getByText("Choose yes or no for each event.")).toBeInTheDocument();
    expect(calls.response).not.toHaveBeenCalled();
  });

  it("shows both values and lets the second recipient choose when answers clash", async () => {
    calls.contact.mockResolvedValue(true);
    calls.response.mockResolvedValue({
      conflict: true,
      current: { version: 4, attending: false, meal: "", dietary: "" },
    });
    page(<GroupRsvp data={invitation()} locale="en" />);
    const attend = screen.getByRole("button", { name: "I will attend — Camille Exemple" });
    fireEvent.click(attend);
    const form = attend.closest("form") as HTMLElement;
    fireEvent.click(within(form).getByRole("button", { name: "Save my reply" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Another recipient changed this reply.")).toBeInTheDocument();
    expect(within(dialog).getByText("Not attending")).toBeInTheDocument();
    expect(within(dialog).getByText("Attending")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep the saved reply" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(
      screen.getByRole("button", { name: "I won't attend — Camille Exemple" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(calls.response).toHaveBeenCalledTimes(1);
  });

  it("locks the reply once replies are closed", () => {
    page(<GroupRsvp data={invitation({}, { rsvpOpen: false })} locale="en" />);
    expect(screen.getByText("Replies are now closed.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "I will attend — Camille Exemple" })).toBeDisabled();
  });
});

describe("Find my table", () => {
  const tables = [
    { id: "t1", name: "Cèdre", capacity: 8, x: 20, y: 30 },
    { id: "t2", name: "Olivier", capacity: 8, x: 70, y: 60 },
    { id: "t3", name: "Jasmin", capacity: 8, x: 45, y: 80 },
  ];
  const seats = [
    { id: "s1", table_id: "t1", guest_id: camille, guest_name: "Camille Exemple", group_id: group },
    { id: "s2", table_id: "t2", guest_id: alex, guest_name: "Alex Exemple", group_id: group },
    {
      id: "s3",
      table_id: "t3",
      guest_id: "other",
      guest_name: "Sami Autre",
      group_id: "other-group",
    },
  ];

  it("highlights each table of a family seated apart and names its member there", () => {
    const { container } = page(<Seating data={invitation({ tables, seats })} locale="en" />);
    const own = [...container.querySelectorAll('.floor-table[data-own="true"]')];
    expect(own.map((table) => table.id)).toEqual(["plan-t1", "plan-t2"]);
    expect(own[0]).toHaveTextContent("Camille Exemple");
    expect(own[1]).toHaveTextContent("Alex Exemple");
    expect(container.querySelector("#plan-t3")).toHaveAttribute("data-own", "false");
    // The complete named plan stays readable as text.
    expect(screen.getByText("Sami Autre")).toBeInTheDocument();
  });

  it("opens the names of a table when it is tapped", () => {
    const { container } = page(<Seating data={invitation({ tables, seats })} locale="en" />);
    fireEvent.click(container.querySelector("#plan-t3") as HTMLElement);
    expect(within(screen.getByRole("status")).getByText("Sami Autre")).toBeInTheDocument();
  });

  it("says seating is not yet published instead of showing an empty page", () => {
    page(
      <Seating
        data={invitation(
          { tables, seats },
          { seatingPublished: false, seatingDate: "from 20 June" },
        )}
        locale="en"
      />,
    );
    expect(
      screen.getByText(/Seating will appear here once published\. from 20 June/),
    ).toBeInTheDocument();
    expect(screen.queryByText("Sami Autre")).toBeNull();
  });
});

describe("Private postcard", () => {
  it("shows the couple's details only from the private settings", () => {
    page(
      <PrivatePostcard
        data={invitation(
          {},
          {
            coupleNames: "A & B",
            weddingDate: "2030-06-24",
            weddingVenue: "Somewhere",
            rsvpDeadline: "2030-03-01",
          },
        )}
        locale="en"
        onReply={() => {}}
        onFindTable={() => {}}
      />,
    );
    expect(screen.getByText("A & B")).toBeInTheDocument();
    expect(screen.getByText("24 June 2030")).toBeInTheDocument();
    expect(screen.getByText("Somewhere")).toBeInTheDocument();
    expect(screen.getByText("Kindly RSVP by 1 March 2030.")).toBeInTheDocument();
  });

  it("makes Find my table the first action on the wedding day", () => {
    const find = vi.fn();
    page(
      <PrivatePostcard
        data={invitation({}, { weddingDay: true })}
        locale="en"
        onReply={() => {}}
        onFindTable={find}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Find my table" }));
    expect(find).toHaveBeenCalledOnce();
  });
});
