import { useRef, useState } from "react";
import type { TextInput } from "react-native";
import type { ZodType } from "zod";

type FormTarget = Pick<React.ComponentRef<typeof TextInput>, "focus">;

export interface AuthFormProps {
  onSuccess: () => void;
  onChange?: () => void;
  onBusyChange?: (value: boolean) => void;
  onFailure: () => void;
}

/** El esquema de dominio es la única fuente de mensajes y normalización. */
export function useAuthForm<Values extends Record<string, string | boolean>>(
  schema: ZodType<Values>,
  initial: Values,
  callbacks: AuthFormProps,
  submit: (data: Values) => Promise<void>,
  describeError: (error: unknown) => string,
) {
  const [values, setValues] = useState(initial);
  const [validated, setValidated] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const inputs = useRef<Partial<Record<keyof Values, FormTarget | null>>>({});
  const controlRef = (key: keyof Values) => (target: FormTarget | null) => {
    inputs.current[key] = target;
  };
  const submitting = useRef(false);

  const validate = () => schema.safeParse(values);
  const result = validated ? validate() : undefined;
  const errors: Partial<Record<keyof Values, string>> = {};
  if (result && !result.success) {
    for (const issue of result.error.issues) {
      const key = issue.path[0] as keyof Values;
      errors[key] ??= issue.message;
    }
  }

  const change = <K extends keyof Values>(name: K, value: Values[K]) => {
    callbacks.onChange?.();
    setValues((current) => ({ ...current, [name]: value }));
    setMessage("");
  };

  const handleSubmit = async () => {
    if (submitting.current) return;
    callbacks.onChange?.();
    const parsed = validate();
    setValidated(true);
    if (!parsed.success) {
      // El orden de campos del formulario no siempre coincide con el de Zod.
      const first = Object.keys(initial).find((key) =>
        parsed.error.issues.some((issue) => issue.path[0] === key),
      );
      if (!first) return;
      const target = inputs.current[first];
      target?.focus();
      // WebKit puede dejar la etiqueta recortada al insertar los errores.
      requestAnimationFrame(() => {
        if (target && inputs.current[first] === target &&
            "scrollIntoView" in target && typeof target.scrollIntoView === "function") {
          target.scrollIntoView({ block: "center", inline: "nearest" });
        }
      });
      return;
    }
    submitting.current = true;
    setBusy(true);
    callbacks.onBusyChange?.(true);
    setMessage("");
    try {
      await submit(parsed.data);
      callbacks.onSuccess();
    } catch (err) {
      setMessage(describeError(err));
      callbacks.onFailure();
    } finally {
      submitting.current = false;
      setBusy(false);
      callbacks.onBusyChange?.(false);
    }
  };

  function field<K extends keyof Values>(key: K, next?: keyof Values) {
    return {
      inputRef: controlRef(key),
      value: String(values[key]),
      onChangeText: (value: string) => change(key, value as Values[K]),
      error: errors[key],
      editable: !busy,
      returnKeyType: next ? ("next" as const) : ("done" as const),
      onSubmitEditing: next
        ? () => inputs.current[next]?.focus()
        : handleSubmit,
    };
  }
  return { values, busy, errors, message, field, controlRef, change, handleSubmit };
}
