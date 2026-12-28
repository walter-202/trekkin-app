import React, { useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import {
  ChevronDown,
  ChevronUp,
  Search,
  List,
  Images,
  SlidersHorizontal,
  X,
} from "lucide-react-native";
import { AndeanTheme } from "../../theme";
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
  return (
    <View style={styles.choices}>
      {(Object.keys(labels) as T[]).map((key) => {
        const active = key === selected;
        return (
          <Pressable
            key={key}
            onPress={() => choose(key)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityLabel={prefix + " " + labels[key]}
            style={({ pressed }) => [
              styles.chip,
              active && styles.active,
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.chipText, active && styles.selected]}>
              {labels[key]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

interface FilterProps {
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
  const { texto, dificultad, distanceRange, durationRange } = value;
  const active =
    Number(distanceRange !== "all") + Number(durationRange !== "all");
  const Chevron = expanded ? ChevronUp : ChevronDown;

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
            <Pressable
              accessibilityLabel="Borrar texto de búsqueda"
              accessibilityRole="button"
              onPress={() => onChange({ texto: "" })}
              style={styles.square}
            >
              <X size={17} color={colors.fieldLabel} />
            </Pressable>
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
      <View style={styles.toolbar}>
        <Pressable
          onPress={onExpand}
          accessibilityLabel="Mostrar u ocultar filtros avanzados de distancia y duración"
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          style={({ pressed }) => [styles.control, pressed && styles.pressed]}
        >
          <SlidersHorizontal size={15} color={colors.cta} />
          <Text style={styles.action}>
            {active ? `Filtros (${active})` : "Filtros"}
          </Text>
          <Chevron size={15} color={colors.cta} />
        </Pressable>
        {filtered && (
          <Pressable
            onPress={onClear}
            accessibilityRole="button"
            accessibilityLabel="Limpiar filtros de búsqueda"
            style={({ pressed }) => [styles.control, pressed && styles.pressed]}
          >
            <X size={15} color={colors.cta} />
            <Text style={styles.action}>Limpiar</Text>
          </Pressable>
        )}
        {count !== undefined && (
          <Text style={styles.count} accessibilityLiveRegion="polite">
            {count === 1 ? "1 ruta" : count + " rutas"}
            {hasMore ? " en esta lista" : ""}
          </Text>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            compact ? "Ver con fotos" : "Ver en lista compacta"
          }
          onPress={onToggle}
          style={({ pressed }) => [
            styles.square,
            styles.toggle,
            pressed && styles.pressed,
          ]}
        >
          {compact ? (
            <Images size={19} color={colors.cta} />
          ) : (
            <List size={20} color={colors.cta} />
          )}
        </Pressable>
      </View>
      {expanded && (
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
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: spacing.xs },
  wide: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  wideSearch: { flex: 1 },
  wideChoices: { flex: 1.3 },
  mobileChoices: { paddingTop: spacing.xs },
  square: {
    width: touchTarget,
    height: touchTarget,
    alignItems: "center",
    justifyContent: "center",
  },
  toggle: {
    backgroundColor: colors.successBg,
    borderRadius: borderRadius.full,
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
    minHeight: touchTarget,
    fontSize: sizes.md,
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
    borderRadius: borderRadius.full,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.xs,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    backgroundColor: colors.sheet,
  },
  active: { backgroundColor: colors.cta, borderColor: colors.cta },
  pressed: { opacity: 0.72 },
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
    minHeight: touchTarget,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  action: { fontSize: sizes.sm, fontWeight: "700", color: colors.cta },
  count: {
    fontSize: sizes.sm,
    color: colors.inkSecondary,
    fontWeight: "700",
    marginLeft: "auto",
  },
  filterGroup: { flexGrow: 1, gap: spacing.xs },
  advanced: {
    borderRadius: borderRadius.lg,
    backgroundColor: colors.field,
    gap: spacing.sm,
    padding: spacing.sm,
  },
  label: { fontSize: sizes.sm, fontWeight: "700", color: colors.ink },
});
