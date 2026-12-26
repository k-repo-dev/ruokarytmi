import {
  Button,
  Label,
  ListBox,
  ListBoxItem,
  Popover,
  Select,
  SelectValue,
} from "react-aria-components";

/** A From or To picker over the plan's days. */
export function DateSelect(props: {
  label: string;
  value: string;
  options: { id: string; label: string }[];
  onChange: (date: string) => void;
}) {
  return (
    <Select
      value={props.value}
      onChange={(key) => {
        if (typeof key === "string") props.onChange(key);
      }}
      className="flex flex-col gap-1"
    >
      <Label className="text-sm text-muted">{props.label}</Label>
      <Button className="inline-flex min-h-11 min-w-32 items-center justify-between gap-2 rounded-full border border-line bg-white px-4 font-bold outline-accent outline-offset-2 focus-visible:outline-2">
        <SelectValue />
        <span aria-hidden="true">▾</span>
      </Button>
      <Popover className="min-w-(--trigger-width) rounded-2xl border border-line bg-white p-1 shadow-xl">
        <ListBox items={props.options} className="max-h-80 overflow-y-auto outline-none">
          {(item) => (
            <ListBoxItem
              id={item.id}
              className="flex min-h-11 cursor-pointer items-center rounded-xl px-3 outline-none data-[focused]:bg-[#f6eadb] data-[selected]:font-bold data-[selected]:text-accent"
            >
              {item.label}
            </ListBoxItem>
          )}
        </ListBox>
      </Popover>
    </Select>
  );
}
