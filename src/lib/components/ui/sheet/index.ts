import { Dialog as DialogPrimitive } from "bits-ui";

export const SheetTrigger = DialogPrimitive.Trigger;
export const SheetClose = DialogPrimitive.Close;
export { default as Sheet } from "./Sheet.svelte";
export { default as SheetContent, sheetVariants, type SheetSide } from "./SheetContent.svelte";
export { default as SheetHeader } from "./SheetHeader.svelte";
export { default as SheetTitle } from "./SheetTitle.svelte";
export { default as SheetDescription } from "./SheetDescription.svelte";
export { default as SheetFooter } from "./SheetFooter.svelte";
