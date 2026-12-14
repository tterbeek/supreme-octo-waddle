import { createContext, useContext } from "react";
import type { Status } from "./service";
export const PlusContext = createContext<{
  status: Status | null;
  refresh: () => void;
}>({ status: null, refresh: () => {} });
export const usePlus = () => useContext(PlusContext);
