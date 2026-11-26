import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  FirestoreConnectionState,
  getFirebaseServices,
  testFirestoreConnection,
} from '@/src/config/firebase';
import { useTranslation } from '@/src/i18n/LanguageContext';
import {
  ensureUserProfileDoc,
  loadActiveShopAndMember,
  logoutCurrentUser,
  updateUserLanguagePref,
} from '@/src/services/authAndShopService';
import { Language, Shop, ShopMember, UserProfile } from '@/src/types';

interface AuthContextValue {
  firebaseUser: User | null;
  userProfile: UserProfile | null;
  shop: Shop | null;
  member: ShopMember | null;
  authLoading: boolean;
  shopLoading: boolean;
  connectionState: FirestoreConnectionState;
  authError: string | null;
  setLanguageWithSync: (lang: Language) => Promise<void>;
  setOnboardedShop: (shop: Shop, member: ShopMember) => void;
  setUpdatedShop: (shop: Shop) => void;
  refreshUserAndShop: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { language, setLanguage } = useTranslation();

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [shop, setShop] = useState<Shop | null>(null);
  const [member, setMember] = useState<ShopMember | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [shopLoading, setShopLoading] = useState<boolean>(false);
  const [connectionState, setConnectionState] = useState<FirestoreConnectionState>('checking');
  const [authError, setAuthError] = useState<string | null>(null);

  const loadProfileAndShop = useCallback(
    async (user: User) => {
      setShopLoading(true);
      setAuthError(null);
      try {
        const profile = await ensureUserProfileDoc(user, language);
        setUserProfile(profile);
        if (profile.preferredLanguage !== language) {
          setLanguage(profile.preferredLanguage);
        }

        const shopData = await loadActiveShopAndMember(user.uid, profile.activeShopId);
        if (shopData) {
          setShop(shopData.shop);
          setMember(shopData.member);
        } else {
          setShop(null);
          setMember(null);
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        setAuthError(message);
      } finally {
        setShopLoading(false);
      }
    },
    [language, setLanguage]
  );

  useEffect(() => {
    let active = true;
    void testFirestoreConnection().then((state) => {
      if (active) {
        setConnectionState(state);
      }
    });

    const services = getFirebaseServices();
    if (!services) {
      setAuthLoading(false);
      setConnectionState('unconfigured');
      return () => {
        active = false;
      };
    }

    const unsubscribe = onAuthStateChanged(services.auth, async (user) => {
      if (!active) return;
      setFirebaseUser(user);
      if (user) {
        await loadProfileAndShop(user);
      } else {
        setUserProfile(null);
        setShop(null);
        setMember(null);
        setShopLoading(false);
      }
      if (active) {
        setAuthLoading(false);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
    // Intentionally run once on mount to keep a single auth listener
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setLanguageWithSync = useCallback(
    async (nextLang: Language) => {
      setLanguage(nextLang);
      if (firebaseUser) {
        setUserProfile((prev) => (prev ? { ...prev, preferredLanguage: nextLang } : prev));
        try {
          await updateUserLanguagePref(firebaseUser.uid, nextLang);
        } catch (error) {
          console.error('Failed to persist language preference to Firestore:', error);
        }
      }
    },
    [firebaseUser, setLanguage]
  );

  const setOnboardedShop = useCallback((newShop: Shop, newMember: ShopMember) => {
    setShop(newShop);
    setMember(newMember);
    setUserProfile((prev) =>
      prev
        ? {
            ...prev,
            activeShopId: newShop.id,
            displayName: newShop.ownerName,
          }
        : prev
    );
  }, []);

  const setUpdatedShop = useCallback((updated: Shop) => {
    setShop(updated);
  }, []);

  const refreshUserAndShop = useCallback(async () => {
    if (firebaseUser) {
      await loadProfileAndShop(firebaseUser);
    }
  }, [firebaseUser, loadProfileAndShop]);

  const logout = useCallback(async () => {
    await logoutCurrentUser();
    setFirebaseUser(null);
    setUserProfile(null);
    setShop(null);
    setMember(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      firebaseUser,
      userProfile,
      shop,
      member,
      authLoading,
      shopLoading,
      connectionState,
      authError,
      setLanguageWithSync,
      setOnboardedShop,
      setUpdatedShop,
      refreshUserAndShop,
      logout,
    }),
    [
      firebaseUser,
      userProfile,
      shop,
      member,
      authLoading,
      shopLoading,
      connectionState,
      authError,
      setLanguageWithSync,
      setOnboardedShop,
      setUpdatedShop,
      refreshUserAndShop,
      logout,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
