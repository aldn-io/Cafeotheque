import { getNextCoffeeNum } from "@/data/repo";
import { photoAccess } from "@/lib/capture/access";
import { formatNum } from "@/lib/format";
import { getDialProps } from "./dial-data";
import { Home, type View } from "./Home";

/** The home page's data: the dial and the next coffee number, for both of its views. */
export async function HomeLoader({ view }: { view: View }) {
  const [dial, num, photos] = await Promise.all([
    getDialProps(),
    getNextCoffeeNum(),
    photoAccess(),
  ]);
  return <Home dial={dial} nextNum={formatNum(num)} photos={photos} initialView={view} />;
}
