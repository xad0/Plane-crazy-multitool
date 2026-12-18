import { describeUpdate, installUpdate, skipUpdate, useUpdate } from "../lib/update";

/** A slim notice in the Android app when a newer version has been released. */
export function UpdateBanner() {
  const state = useUpdate();
  const { status, update } = state;
  if (!update || status !== "available") return null;
  return (
    <div className="update-banner" role="status">
      <span>{describeUpdate(state)}</span>
      <button type="button" className="go" onClick={installUpdate}>Download update</button>
      <button type="button" onClick={skipUpdate}>Later</button>
    </div>
  );
}
