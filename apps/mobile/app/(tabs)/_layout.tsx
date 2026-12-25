import { useQuery } from '@tanstack/react-query';
import { Tabs } from 'expo-router';
import {
  Flame,
  LayoutGrid,
  MessageCircle,
  Star,
  UserRound,
} from 'lucide-react-native';
import React, { ComponentProps } from 'react';
import { Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/AppText';
import { CampaignPopupModal } from '@/components/CampaignPopupModal';
import { Strings, tText } from '@/constants/i18n';
import { useAppUpdates } from '@/hooks/useAppUpdates';
import { useAuth } from '@/providers/AuthProvider';
import { useLanguage } from '@/providers/LanguageProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { ChatApi } from '@/services/api/chat.api';
import { DiscoveryApi } from '@/services/api/discovery.api';
import { RequestsApi } from '@/services/api/requests.api';
import { QueryKeys } from '@/services/query-keys';

type SolaTabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

const VISIBLE_TABS = new Set(['index', 'explore', 'requests', 'chats', 'profile']);

const SolaTabBar = React.memo(function SolaTabBar({
  state,
  emitter,
  navigateToTab,
}: SolaTabBarProps) {
  const { language, isRTL } = useLanguage();
  const { colors } = useTheme();
  const { isAuthenticated, me } = useAuth();
  const { hasPendingUpdate } = useAppUpdates({ autoCheck: false });
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const isWideWeb = Platform.OS === 'web' && width > 560;

  const isOnboarded = isAuthenticated && Boolean(me?.user.onboardingCompleted);

  const incomingRequestsQuery = useQuery({
    queryKey: QueryKeys.incomingRequests,
    queryFn: () => RequestsApi.getIncoming(),
    enabled: isOnboarded,
    staleTime: 30_000,
  });

  const admirersQuery = useQuery({
    queryKey: QueryKeys.admirers,
    queryFn: () => DiscoveryApi.getAdmirers(),
    enabled: isOnboarded,
    staleTime: 30_000,
  });

  const conversationsQuery = useQuery({
    queryKey: [...QueryKeys.conversations, 'all'],
    queryFn: () => ChatApi.listConversations('all'),
    enabled: isOnboarded,
    staleTime: 20_000,
  });

  const likesBadgeCount = Math.max(
    incomingRequestsQuery.data?.requests.length ?? 0,
    admirersQuery.data?.totalCount ?? 0
  );

  const unreadTotal = (conversationsQuery.data?.conversations ?? []).reduce(
    (sum, item) => sum + (item.unreadCount ?? 0),
    0
  );

  const tabsMeta = [
    {
      key: 'index',
      label: tText(Strings.tabs.discover, language),
      Icon: Flame,
      activeColor: colors.brand,
      badge: 0,
      badgeColor: colors.brand,
    },
    {
      key: 'explore',
      label: tText(Strings.tabs.explore, language),
      Icon: LayoutGrid,
      activeColor: colors.brand,
      badge: 0,
      badgeColor: colors.brand,
    },
    {
      key: 'requests',
      label: tText(Strings.tabs.requests, language),
      Icon: Star,
      activeColor: colors.gold,
      badge: likesBadgeCount,
      badgeColor: colors.gold,
    },
    {
      key: 'chats',
      label: tText(Strings.tabs.chats, language),
      Icon: MessageCircle,
      activeColor: colors.brand,
      badge: unreadTotal,
      badgeColor: colors.brand,
    },
    {
      key: 'profile',
      label: tText(Strings.tabs.profile, language),
      Icon: UserRound,
      activeColor: colors.brand,
      badge: 0,
      badgeColor: colors.brand,
    },
  ];

  const visibleRoutes = state.routes.filter((r) => VISIBLE_TABS.has(r.name));
  const orderedRoutes = isRTL ? [...visibleRoutes].reverse() : visibleRoutes;

  return (
    <View
      style={[
        styles.barOuter,
        {
          backgroundColor: colors.bg,
          borderTopColor: colors.border,
          paddingBottom: Math.max(insets.bottom, 6),
        },
        isWideWeb && { alignItems: 'center' },
      ]}
    >
      <View style={[styles.barInner, isWideWeb && { maxWidth: 460 }]}>
        {orderedRoutes.map((route) => {
          const realIndex = state.routes.findIndex((r) => r.key === route.key);
          const focused = state.index === realIndex;
          const meta = tabsMeta.find((m) => m.key === route.name) ?? tabsMeta[0];
          const Icon = meta.Icon;

          const onPress = () => {
            const event = emitter.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!focused && !event.defaultPrevented) {
              navigateToTab(route.key);
            }
          };

          const showUpdateDot = meta.key === 'profile' && hasPendingUpdate;

          return (
            <Pressable
              key={route.key}
              onPress={onPress}
              style={styles.tabBtn}
              accessibilityRole="tab"
              accessibilityLabel={meta.label}
              accessibilityState={{ selected: focused }}
            >
              <View style={styles.iconWrap}>
                <Icon
                  size={24}
                  color={focused ? meta.activeColor : colors.textMuted}
                  fill={
                    focused && (meta.key === 'index' || meta.key === 'requests')
                      ? meta.activeColor
                      : 'transparent'
                  }
                  strokeWidth={focused ? 2.3 : 1.9}
                />
                {meta.badge > 0 ? (
                  <View
                    style={[
                      styles.badgeDot,
                      { backgroundColor: meta.badgeColor, borderColor: colors.bg },
                    ]}
                  >
                    <AppText
                      latin
                      size={9.5}
                      weight="bold"
                      color={meta.key === 'requests' ? '#111418' : '#FFFFFF'}
                      align="center"
                    >
                      {meta.badge > 9 ? '9+' : meta.badge}
                    </AppText>
                  </View>
                ) : showUpdateDot ? (
                  <View
                    style={[
                      styles.updateDot,
                      { backgroundColor: colors.brand, borderColor: colors.bg },
                    ]}
                  />
                ) : null}
              </View>
              <AppText
                size={10}
                weight={focused ? 'bold' : 'medium'}
                color={focused ? meta.activeColor : colors.textMuted}
                align="center"
                numberOfLines={1}
              >
                {meta.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
});

export default function TabsLayout() {
  const { colors } = useTheme();

  return (
    <>
      <Tabs
        tabBar={(props) => <SolaTabBar {...props} />}
        detachInactiveScreens={false}
        screenOptions={{
          headerShown: false,
          lazy: false,
          animation: 'none',
          freezeOnBlur: true,
          sceneStyle: { flex: 1, backgroundColor: colors.bg },
        }}
      >
        <Tabs.Screen name="index" />
        <Tabs.Screen name="explore" />
        <Tabs.Screen name="requests" />
        <Tabs.Screen name="chats" />
        <Tabs.Screen name="profile" />
        {/* Keep plans routable via /(tabs)/plans without rendering a 6th tab icon */}
        <Tabs.Screen name="plans" options={{ href: null }} />
      </Tabs>
      <CampaignPopupModal />
    </>
  );
}

const styles = StyleSheet.create({
  barOuter: {
    borderTopWidth: 1,
    paddingTop: 6,
  },
  barInner: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 6,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingVertical: 4,
  },
  iconWrap: {
    position: 'relative',
  },
  badgeDot: {
    position: 'absolute',
    top: -5,
    right: -10,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
  },
  updateDot: {
    position: 'absolute',
    top: -2,
    right: -4,
    width: 11,
    height: 11,
    borderRadius: 5.5,
    borderWidth: 2,
  },
});
