import { useCallback, useRef, useState } from "react";

export const useConfirm = () => {
  const [confirmState, setConfirmState] = useState(null);
  const resolverRef = useRef(null);

  const requestConfirm = useCallback((options) => {
    return new Promise((resolve) => {
      resolverRef.current = resolve;
      setConfirmState({
        title: options.title || "请确认",
        message: options.message || "",
        confirmText: options.confirmText || "确认",
        cancelText: options.cancelText || "取消",
        tone: options.tone || "warning"
      });
    });
  }, []);

  const resolveConfirm = useCallback((result) => {
    const resolver = resolverRef.current;
    resolverRef.current = null;
    setConfirmState(null);
    if (resolver) resolver(result);
  }, []);

  return { confirmState, requestConfirm, resolveConfirm };
};
