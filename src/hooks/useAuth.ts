import { useState, useEffect } from "react";
import type { User } from "firebase/auth";
import {
  auth,
  ADMIN_EMAIL,
  loginAnonymously,
  syncGoogleUserProfile,
} from "../services/firebase";

export const useAuth = () => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // 監聽 Firebase 登入狀態變化
    const unsubscribe = auth.onAuthStateChanged((currentUser) => {
      if (currentUser) {
        setUser(currentUser);
        setLoading(false);
        if (!currentUser.isAnonymous) {
          syncGoogleUserProfile(currentUser).catch((err) =>
            console.error("同步使用者資料失敗:", err),
          );
        }
      } else {
        // 若未登入，自動觸發匿名登入
        loginAnonymously().catch((err) => {
          console.error("匿名登入失敗:", err);
          setLoading(false);
        });
      }
    });

    // 遵守 Firebase Best Practices: 清除監聽器
    return () => unsubscribe();
  }, []);

  const isGoogleUser = Boolean(user && !user.isAnonymous);
  const isAdmin = Boolean(
    isGoogleUser && user?.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase(),
  );

  return { user, loading, isGoogleUser, isAdmin };
};
