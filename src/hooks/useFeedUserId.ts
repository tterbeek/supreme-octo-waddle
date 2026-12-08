import { useEffect, useState } from "react";
import { getCurrentUser } from "../services/auth.service";
import { supabase } from "../supabaseClient";

export function useFeedUserId() {
  const [userId, setUserId] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    let authChanged = false;
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      authChanged = true;
      setUserId(session?.user.id ?? null);
    });
    void getCurrentUser().then(user => {
      if (current && !authChanged) setUserId(user?.id ?? null);
    }).catch(() => {});
    return () => {
      current = false;
      data.subscription.unsubscribe();
    };
  }, []);
  return userId;
}
