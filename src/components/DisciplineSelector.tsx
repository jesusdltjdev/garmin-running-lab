import React from "react";
import { SegmentedControl } from "../ui";
import { DISCIPLINE_OPTIONS, DisciplineFilter } from "../lib/discipline";

interface DisciplineSelectorProps {
  value: DisciplineFilter;
  onChange: (next: DisciplineFilter) => void;
  size?: "sm" | "md";
  className?: string;
}

/** Conmutador global de disciplina (Triatlón / Carrera / Ciclismo / Natación). */
export const DisciplineSelector: React.FC<DisciplineSelectorProps> = ({
  value,
  onChange,
  size = "sm",
  className
}) => (
  <SegmentedControl<DisciplineFilter>
    ariaLabel="Filtro de disciplina"
    size={size}
    className={className}
    value={value}
    onChange={onChange}
    options={DISCIPLINE_OPTIONS}
  />
);
