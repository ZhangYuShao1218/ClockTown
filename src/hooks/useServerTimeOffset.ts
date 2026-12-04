import { useEffect, useState } from "react";
import { onValue, ref } from "firebase/database";
import { db } from "../services/firebase";

/**
 * 訂閱 Firebase RTDB `.info/serverTimeOffset`（毫秒），
 * 讓所有客戶端（說書人與玩家）以統一的伺服器時間計算投票指針與鎖定進度，
 * 避免因各裝置本地時鐘誤差導致玩家看不到指針旋轉或提前鎖票。
 */
export function useServerTimeOffset(): number {
  const [offset, setOffset] = useState(0);

  useEffect(() => {
    const offsetRef = ref(db, ".info/serverTimeOffset");
    const unsubscribe = onValue(offsetRef, (snap) => {
      const val = snap.val();
      setOffset(typeof val === "number" ? val : 0);
    });
    return () => unsubscribe();
  }, []);

  return offset;
}
