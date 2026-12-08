import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ImagePreviewDialog } from "@/components/ImagePreviewDialog";

it("shows the uploaded image enlarged and closes on request", () => {
  const onClose = vi.fn();
  render(<ImagePreviewDialog image={{ name: "海报.png", preview: "blob:poster" }} onClose={onClose} />);
  expect(screen.getByRole("dialog")).toBeTruthy();
  expect(screen.getByRole("img", { name: "海报.png" }).getAttribute("src")).toBe("blob:poster");
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  expect(onClose).toHaveBeenCalledTimes(1);
});
