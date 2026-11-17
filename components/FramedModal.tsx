import { PhoneFrame } from "@/components/PhoneFrame";
import React from "react";
import { Modal as NativeModal, type ModalProps } from "react-native";

/**
 * React Native's Modal, kept inside the app's phone-shaped column on iPad.
 * iOS presents a modal over the whole window, outside the root PhoneFrame, so
 * its content gets its own frame. Identical to Modal on iPhone. Use this
 * instead of importing Modal from react-native.
 */
export function Modal({ children, ...props }: ModalProps) {
  return (
    <NativeModal {...props}>
      <PhoneFrame sideColor={props.transparent ? "transparent" : undefined}>{children}</PhoneFrame>
    </NativeModal>
  );
}
