import { describeUpdate, installUpdate, reopenInstaller, skipUpdate, useUpdate } from "../lib/update";

/** A slim notice in the Android app when a newer version has been released, with its download progress. */
export function UpdateBanner() {
  const state = useUpdate();
  const { status, update, progress } = state;
  if (!update || !["available", "downloading", "ready", "permission", "error"].includes(status)) return null;
  const text = status === "available" ? `Version ${update.version} is ready` : describeUpdate(state);
  return (
    <div className="update-banner" role="status">
      <span>{text}</span>
      {status === "ready" && <button type="button" className="go" onClick={reopenInstaller}>Install</button>}
      {(status === "available" || status === "permission") && <button type="button" className="go" onClick={installUpdate}>Update</button>}
      {status === "error" && <button type="button" className="go" onClick={installUpdate}>Try again</button>}
      {status !== "downloading" && <button type="button" onClick={skipUpdate}>Later</button>}
      {status === "downloading" && <i className="bar" style={{ width: `${progress ?? 0}%` }} />}
    </div>
  );
}
