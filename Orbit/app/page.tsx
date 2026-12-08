import Dashboard from "../components/Dashboard";
import { owner, read } from "../db/workspace";
import { initial, todayKey } from "../lib/domain";

export const dynamic = "force-dynamic";

export default async function Page() {
  const date = todayKey();
  const key = await owner();
  let seed = initial(date);
  let rev = 0;
  let mode = "signin";

  if (key) {
    try {
      const loaded = await read(key, date);
      seed = loaded.state;
      rev = loaded.revision;
      mode = "ready";
    } catch {
      mode = "error";
    }
  }

  return <Dashboard seed={seed} rev={rev} date={date} mode={mode} />;
}
