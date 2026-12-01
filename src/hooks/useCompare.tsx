import { useCallback, useMemo } from "react";
import type { FundFromDB } from "@/lib/api";
import { useUniversalCompare } from "@/hooks/useUniversalCompare";

/**
 * Fund-shaped view of the universal compare store. All compare trays, buttons
 * and modals read one selection, so Clear and Compare act on every surface.
 */
export const useCompare = () => {
  const { selected: items, category, add: addItem, remove, clear, isSelected, isOpen, setIsOpen } = useUniversalCompare();

  const selected = useMemo(
    () => (category === "fund" ? items.map((item) => item.data as FundFromDB) : []),
    [items, category],
  );

  const add = useCallback(
    (fund: FundFromDB) => addItem({ id: fund.id, category: "fund", title: fund.name, subtitle: fund.manager, data: fund }),
    [addItem],
  );

  return { selected, add, remove, clear, isSelected, isOpen, setIsOpen };
};
