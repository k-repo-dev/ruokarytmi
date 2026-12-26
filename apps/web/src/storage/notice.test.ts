import { expect, test } from "vitest";
import { createStorageNotice } from "./notice";

test("many reports show one notice; once dismissed it stays dismissed", () => {
  const notice = createStorageNotice();
  let changes = 0;
  notice.subscribe(() => changes++);
  expect(notice.shown()).toBe(false);
  notice.report();
  notice.report();
  expect(notice.shown()).toBe(true);
  notice.dismiss();
  notice.report();
  expect(notice.shown()).toBe(false);
  expect(changes).toBe(2);
});
