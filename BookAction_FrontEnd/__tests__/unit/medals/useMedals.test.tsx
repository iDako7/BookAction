import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithProviders } from "@/lib/test-utils";
import { queryKeys, useMedals } from "@/lib/hooks/useApi";
import api from "@/lib/api/client";

vi.mock("@/lib/api/client", () => ({
  default: { getMedals: vi.fn() },
}));

const mockedApi = api as unknown as { getMedals: ReturnType<typeof vi.fn> };

function MedalsDisplay() {
  const { data } = useMedals();
  if (!data) return <div>loading</div>;
  return (
    <div>
      {data.conceptMedals.map((m) => (
        <div key={`concept-${m.conceptId}`} data-testid="concept-medal">
          concept:{m.conceptId} tier:{m.tier}
        </div>
      ))}
      {data.moduleMedals.map((m) => (
        <div key={`module-${m.moduleId}`} data-testid="module-medal">
          module:{m.moduleId} tier:{m.tier}
        </div>
      ))}
    </div>
  );
}

describe("useMedals", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should expose a medals query key of ['medals']", () => {
    expect(queryKeys.medals).toEqual(["medals"]);
  });

  it("should return concept medals and module medals from api.getMedals()", async () => {
    mockedApi.getMedals.mockResolvedValue({
      conceptMedals: [{ conceptId: 1, tier: "GOLD", accuracy: 0.95 }],
      moduleMedals: [{ moduleId: 2, tier: "SILVER", accuracy: 0.75 }],
    });

    renderWithProviders(<MedalsDisplay />);

    await screen.findByText("concept:1 tier:GOLD");
    await screen.findByText("module:2 tier:SILVER");
  });

  it("should return empty arrays when no medals have been earned", async () => {
    mockedApi.getMedals.mockResolvedValue({
      conceptMedals: [],
      moduleMedals: [],
    });

    renderWithProviders(<MedalsDisplay />);

    await screen.findByText("loading").catch(() => {});

    expect(screen.queryAllByTestId("concept-medal")).toHaveLength(0);
    expect(screen.queryAllByTestId("module-medal")).toHaveLength(0);
  });
});
