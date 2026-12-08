import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ text: "重复弹窗回归通知" }));
vi.mock("@tanstack/react-query", () => ({ useQuery: () => ({ data: { announcement_text: state.text, announcement_enabled: true } }) }));
vi.mock("@/lib/announcement-query", () => ({ announcementQuery: {} }));
import { Announcement } from "@/components/Announcement";

afterEach(() => vi.restoreAllMocks());

it("closing survives login remounts even when browser storage is unavailable", () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
  const first = render(<Announcement />);
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  first.unmount();
  const second = render(<Announcement />);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "查看公告" }));
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  second.unmount();
});

it("a previously seen notice does not reopen when cached content returns after a new notice", () => {
  state.text = "通知A-缓存切换";
  const view = render(<Announcement />);
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  state.text = "通知B-真正更新";
  view.rerender(<Announcement />);
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  view.unmount();
  state.text = "通知A-缓存切换";
  const again = render(<Announcement />);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  again.unmount();
});