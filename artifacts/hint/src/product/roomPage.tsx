import { lazy, useState, type ComponentType } from "react";
import type { preloadable } from "../lib/preload";

// React.lazy suspends even for a cached import. Use the resolved component
// directly on warm visits and keep its type stable for the entire visit.
export function roomPage<T, P extends object>(room: ReturnType<typeof preloadable<T>>, page: (module: T) => ComponentType<P>) {
  const ColdPage = lazy(() => room.load().then(module => ({ default: page(module) })));
  return function Room(props: P) {
    const [Page] = useState(() => {
      const ready = room.current();
      return ready ? page(ready) : ColdPage;
    });
    return <Page {...props} />;
  };
}
