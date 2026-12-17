import { installUpdate, skipUpdate, useUpdate } from "../lib/update";

/** A slim notice in the Android app when a newer version has been released. */
export function UpdateBanner() {
  const { status, update } = useUpdate();
  if (status !== "available" || !update) return null;
  return (
    <div className="update-banner" role="status">
      <span>Version {update.version} is ready</span>
      <button type="button" className="go" onClick={installUpdate}>Update</button>
      <button type="button" onClick={skipUpdate}>Later</button>
    </div>
  );
}
