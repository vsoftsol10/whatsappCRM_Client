
import { useEffect, useRef } from "react";
import { consumeGuideOpen } from "./guideUtils";

export default function useGuideAutoOpen(moduleId, openForm) {
  const openRef = useRef(openForm);
  openRef.current = openForm;

  useEffect(() => {
    if (consumeGuideOpen(moduleId)) openRef.current();
  }, [moduleId]);
}