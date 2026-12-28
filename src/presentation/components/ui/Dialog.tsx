import React from "react";
import { Modal, type ModalProps } from "react-native";
import { useReducedMotion } from "./useReducedMotion";

/** Native modal owns presentation, focus containment and back dismissal. */
export function Dialog({ animationType = "fade", ...props }: ModalProps) {
  const reduced = useReducedMotion();
  return <Modal {...props} animationType={reduced ? "none" : animationType} />;
}
