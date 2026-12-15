import { createContext, useContext } from "react";
export const Preview = createContext(() => {});
export const usePreview = () => useContext(Preview);
