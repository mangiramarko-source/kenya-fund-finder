import { describe, it, expect, vi, beforeEach } from "vitest";
import type { ReactNode } from "react";
import { act, renderHook } from "@testing-library/react";
import { UniversalCompareProvider, useUniversalCompare } from "@/hooks/useUniversalCompare";
import { useCompare } from "@/hooks/useCompare";
import type { FundFromDB } from "@/lib/api";

const trackEvent = vi.hoisted(() => vi.fn());
vi.mock("@/lib/analytics", () => ({ trackEvent }));

const wrapper = ({ children }: { children: ReactNode }) => <UniversalCompareProvider>{children}</UniversalCompareProvider>;

const fund = (id: string) => ({ id, name: `Fund ${id}`, manager: `Manager ${id}` }) as FundFromDB;

const renderStores = () =>
  renderHook(() => ({ funds: useCompare(), universal: useUniversalCompare() }), { wrapper });

describe("compare store", () => {
  beforeEach(() => trackEvent.mockClear());

  it("shares fund selections between the fund table and the universal tray", () => {
    const { result } = renderStores();

    act(() => result.current.funds.add(fund("a")));
    act(() => result.current.funds.add(fund("b")));

    expect(result.current.universal.category).toBe("fund");
    expect(result.current.universal.selected.map((i) => i.id)).toEqual(["a", "b"]);
    expect(result.current.funds.selected.map((f) => f.id)).toEqual(["a", "b"]);
  });

  it("empties every compare surface with one Clear", () => {
    const { result } = renderStores();

    act(() => result.current.funds.add(fund("a")));
    act(() => result.current.universal.clear());

    expect(result.current.funds.selected).toEqual([]);
    expect(result.current.funds.isSelected("a")).toBe(false);
  });

  it("shows no funds in the fund view when another category is selected", () => {
    const { result } = renderStores();

    act(() =>
      result.current.universal.add({ id: "bank-1", category: "savings", title: "Bank", subtitle: "Fixed deposit", data: {} }),
    );

    expect(result.current.funds.selected).toEqual([]);
  });

  it("tracks added items and opened comparisons with their category", () => {
    const { result } = renderStores();

    act(() =>
      result.current.universal.add({ id: "s-1", category: "savings", title: "SACCO", subtitle: "Dividend", data: {} }),
    );
    act(() =>
      result.current.universal.add({ id: "s-2", category: "savings", title: "Bank", subtitle: "Fixed deposit", data: {} }),
    );
    act(() => result.current.universal.setIsOpen(true));

    expect(result.current.universal.isOpen).toBe(true);
    expect(trackEvent).toHaveBeenCalledWith("compare_item_added", { category: "savings", item_count: 2 });
    expect(trackEvent).toHaveBeenCalledWith("compare_opened", { category: "savings", item_count: 2 });
  });
});
