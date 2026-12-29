import React, { useState } from "react";
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import {
  ChevronDown,
  Search,
  List,
  Images,
  SlidersHorizontal,
  Columns2,
  X,
} from "lucide-react-native";
import { AndeanTheme } from "../../theme";
import { ActionSurface, FadeSlideIn, RotatingIcon } from "../../components/ui";
import { difficultyLabels } from "./RouteCard";
import type { CatalogFilters } from "./useRouteCatalog";

const {
  colors,
  touchTarget,
  spacing,
  borderRadius,
  typography: { sizes },
} = AndeanTheme;
const difficulty = { todas: "Todas", ...difficultyLabels };
const compactControlsWidth = 380;
const distances = {
  all: "Todas",
  short: "< 10 km",
  medium: "10–25 km",
  long: "> 25 km",
};
const durations = {
  all: "Todas",
  short: "≤ 2 h",
  medium: "2–6 h",
  long: "> 6 h",
};

function Choices<T extends string>({
  labels,
  prefix,
  selected,
  choose,
}: {
  labels: Record<T, string>;
  prefix: string;
  selected: T;
  choose: (value: T) => void;
}) {
  const { width, fontScale } = useWindowDimensions();
  const narrow = width / fontScale < compactControlsWidth;
  return (
    <View style={styles.choices}>
      {(Object.keys(labels) as T[]).map((key) => {
        const active = key === selected;
        return (
          <ActionSurface
            key={key}
            onPress={() => choose(key)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityLabel={prefix + " " + labels[key]}
            style={({ pressed, hovered }) => [
              styles.chip,
              narrow && styles.narrowChip,
              hovered && !active && styles.chipHover,
              active && styles.active,
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.chipText, active && styles.selected]}>
              {labels[key]}
            </Text>
          </ActionSurface>
        );
      })}
    </View>
  );
}

interface FilterProps {
  onCompare?: () => void;
  expanded: boolean;
  onExpand: () => void;
  compact: boolean;
  onToggle: () => void;
  value: CatalogFilters;
  onChange: (patch: Partial<CatalogFilters>) => void;
  onClear: () => void;
  filtered: boolean;
  count?: number;
  hasMore: boolean;
}
export function CatalogControls({
  expanded,
  onExpand,
  onCompare,
  compact,
  onToggle,
  value,
  onChange,
  onClear,
  filtered,
  count,
  hasMore,
}: FilterProps) {
  const [focused, setFocused] = useState(false);
  const { width, fontScale } = useWindowDimensions();
  const wide = width / fontScale >= 820;
  const narrow = width / fontScale < compactControlsWidth;
  const { texto, dificultad, distanceRange, durationRange } = value;
  const active =
    Number(distanceRange !== "all") + Number(durationRange !== "all");

  return (
    <View style={styles.wrapper}>
      <View style={wide && styles.wide}>
        <View
          style={[
            styles.search,
            wide && styles.wideSearch,
            focused && styles.focused,
          ]}
        >
          <Search size={19} color={focused ? colors.focus : colors.fieldIcon} />
          <TextInput
            style={styles.input}
            value={texto}
            onChangeText={(text) => onChange({ texto: text })}
            maxLength={200}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder="Buscar ruta o región"
            placeholderTextColor={colors.fieldHint}
            returnKeyType="search"
            accessibilityLabel="Buscar rutas"
          />
          {texto.length > 0 && (
            <ActionSurface
              accessibilityLabel="Borrar texto de búsqueda"
              accessibilityRole="button"
              onPress={() => onChange({ texto: "" })}
              style={styles.square}
            >
              <X size={17} color={colors.fieldLabel} />
            </ActionSurface>
          )}
        </View>
        <View style={wide ? styles.wideChoices : styles.mobileChoices}>
          <Choices
            labels={difficulty}
            prefix="Filtrar por"
            selected={dificultad ?? "todas"}
            choose={(key) =>
              onChange({ dificultad: key === "todas" ? undefined : key })
            }
          />
        </View>
      </View>
      <View style={[styles.toolbar, narrow && styles.narrowToolbar]}>
        <ActionSurface
          onPress={onExpand}
          accessibilityLabel="Mostrar u ocultar filtros avanzados de distancia y duración"
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          style={({ pressed, hovered }) => [
            styles.control,
            narrow && styles.narrowControl,
            (hovered || expanded) && styles.controlActive,
            pressed && styles.pressed,
          ]}
        >
          {!narrow && <SlidersHorizontal size={15} color={colors.cta} />}
          <Text style={styles.action}>
            {active ? `Filtros (${active})` : "Filtros"}
          </Text>
          {(!narrow || !active) && (
            <RotatingIcon rotated={expanded}>
              <ChevronDown size={15} color={colors.cta} />
            </RotatingIcon>
          )}
        </ActionSurface>
        {onCompare && (
          <ActionSurface
            onPress={onCompare}
            accessibilityRole="button"
            accessibilityLabel="Comparar rutas"
            style={({ pressed, hovered }) => [
              styles.control,
              narrow && styles.narrowControl,
              hovered && styles.controlActive,
              pressed && styles.pressed,
            ]}
          >
            <Columns2 size={16} color={colors.cta} />
            {(!filtered || wide) && <Text style={styles.action}>Comparar</Text>}
          </ActionSurface>
        )}
        {filtered && (
          <ActionSurface
            onPress={onClear}
            accessibilityRole="button"
            accessibilityLabel="Limpiar filtros de búsqueda"
            style={({ pressed, hovered }) => [
              styles.control,
              narrow && styles.narrowControl,
              hovered && styles.controlActive,
              pressed && styles.pressed,
            ]}
          >
            {!narrow && <X size={15} color={colors.cta} />}
            <Text style={styles.action}>Limpiar</Text>
          </ActionSurface>
        )}
        <View style={styles.listOptions}>
          {count !== undefined && (
            <Text style={styles.count} accessibilityLiveRegion="polite">
              {count === 1 ? "1 ruta" : count + " rutas"}
              {hasMore ? " en esta lista" : ""}
            </Text>
          )}
          <ActionSurface
            accessibilityRole="button"
            accessibilityLabel={
              compact ? "Ver con fotos" : "Ver en lista compacta"
            }
            onPress={onToggle}
            style={({ pressed, hovered }) => [
              styles.square,
              styles.toggle,
              hovered && styles.toggleHover,
              pressed && styles.pressed,
            ]}
          >
            {compact ? (
              <Images size={19} color={colors.cta} />
            ) : (
              <List size={20} color={colors.cta} />
            )}
          </ActionSurface>
        </View>
      </View>
      {expanded && (
        <FadeSlideIn duration={190} offset={6}>
          <View style={[styles.advanced, wide && styles.wide]}>
            <View style={styles.filterGroup}>
              <Text style={styles.label}>Distancia</Text>
              <Choices
                labels={distances}
                prefix="Filtrar distancia"
                selected={distanceRange}
                choose={(range) => onChange({ distanceRange: range })}
              />
            </View>
            <View style={styles.filterGroup}>
              <Text style={styles.label}>Duración</Text>
              <Choices
                labels={durations}
                prefix="Filtrar duración"
                selected={durationRange}
                choose={(range) => onChange({ durationRange: range })}
              />
            </View>
          </View>
        </FadeSlideIn>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: spacing.xs },
  wide: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  wideSearch: { flex: 1 },
  wideChoices: { flex: 1.3 },
  mobileChoices: { paddingTop: spacing.sm },
  square: {
    width: touchTarget,
    height: touchTarget,
    alignItems: "center",
    justifyContent: "center",
  },
  toggle: {
    backgroundColor: colors.successBg,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderColor: "transparent",
  },
  toggleHover: {
    borderColor: colors.successBorder,
  },
  search: {
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: spacing.md,
    paddingRight: spacing.xs,
    gap: spacing.sm,
    backgroundColor: colors.field,
    borderWidth: 2,
    borderColor: colors.fieldBorder,
    borderRadius: borderRadius.lg,
  },
  focused: { borderColor: colors.focus, backgroundColor: colors.sheet },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: touchTarget,
    fontSize: sizes.input,
    color: colors.ink,
    padding: 0,
    outlineStyle: "solid",
    outlineWidth: 0,
  },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  chip: {
    flexGrow: 1,
    minHeight: touchTarget,
    minWidth: touchTarget,
    maxWidth: "100%",
    borderRadius: borderRadius.md,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.sm,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    backgroundColor: colors.sheet,
  },
  chipHover: {
    backgroundColor: colors.fieldHover,
    borderColor: colors.fieldBorderStrong,
  },
  narrowChip: { paddingHorizontal: 0 },
  active: { backgroundColor: colors.cta, borderColor: colors.cta },
  pressed: { opacity: 0.78 },
  chipText: {
    fontSize: sizes.sm,
    fontWeight: "600",
    color: colors.inkSecondary,
  },
  selected: { color: colors.white, fontWeight: "800" },
  toolbar: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: spacing.sm,
    marginTop: spacing.xs,
  },
  control: {
    minWidth: touchTarget,
    minHeight: touchTarget,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: borderRadius.md,
  },
  narrowToolbar: { columnGap: spacing.xs },
  narrowControl: { paddingHorizontal: spacing.xs },
  listOptions: {
    flexDirection: "row",
    alignItems: "center",
    marginLeft: "auto",
    gap: spacing.sm,
    maxWidth: "100%",
  },
  controlActive: {
    backgroundColor: colors.successBg,
  },
  action: { fontSize: sizes.sm, fontWeight: "700", color: colors.cta },
  count: {
    fontSize: sizes.sm,
    color: colors.inkSecondary,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    flexShrink: 1,
  },
  filterGroup: { flexGrow: 1, gap: spacing.xs },
  advanced: {
    borderRadius: borderRadius.lg,
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    gap: spacing.sm,
    padding: spacing.md,
  },
  label: { fontSize: sizes.sm, fontWeight: "700", color: colors.ink },
});
