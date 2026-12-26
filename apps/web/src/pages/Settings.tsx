import { DataSection } from "./DataSection";
import { Placeholder } from "./Placeholder";

/** Settings: for now only the data section (#17); #23 builds the rest. */
export function Settings() {
  return (
    <>
      <Placeholder page="settings" />
      <DataSection />
    </>
  );
}
