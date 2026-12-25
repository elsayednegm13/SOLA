import React, { useEffect } from 'react';
import { StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { RADIUS } from '@/constants/theme';
import { useTheme } from '@/providers/ThemeProvider';

interface SkeletonBoxProps {
  width?: DimensionValue;
  height: number;
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Pure Reanimated shimmer/pulse skeleton block.
 * Light: #EEF1F5 -> #E2E7EE | Dark: #1C222B -> #262E3A
 */
export function SkeletonBox({
  width = '100%',
  height,
  borderRadius = RADIUS.sm,
  style,
}: SkeletonBoxProps) {
  const { isDark } = useTheme();
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withRepeat(
      withTiming(1, { duration: 950, easing: Easing.inOut(Easing.ease) }),
      -1,
      true
    );
    return () => {
      cancelAnimation(progress);
    };
  }, [progress]);

  const animatedStyle = useAnimatedStyle(() => {
    const backgroundColor = interpolateColor(
      progress.value,
      [0, 1],
      isDark ? ['#1C222B', '#262E3A'] : ['#EEF1F5', '#E2E7EE']
    );
    return { backgroundColor };
  }, [isDark]);

  return (
    <Animated.View
      style={[
        { width, height, borderRadius },
        animatedStyle,
        style,
      ]}
    />
  );
}

/** 1. Discover Full-Bleed Swipe Card Skeleton (`app/(tabs)/index.tsx`) */
export function DiscoverCardSkeleton() {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.discoverCard,
        { backgroundColor: colors.card, borderColor: colors.border },
      ]}
    >
      <SkeletonBox height={14} width="100%" borderRadius={RADIUS.pill} style={styles.topBars} />
      <View style={styles.discoverSpacer} />
      <View style={styles.discoverFooter}>
        <SkeletonBox height={26} width="58%" borderRadius={RADIUS.sm} />
        <SkeletonBox height={15} width="40%" borderRadius={RADIUS.xs} />
        <View style={styles.rowGap8}>
          <SkeletonBox height={26} width={88} borderRadius={RADIUS.pill} />
          <SkeletonBox height={26} width={104} borderRadius={RADIUS.pill} />
          <SkeletonBox height={26} width={76} borderRadius={RADIUS.pill} />
        </View>
      </View>
    </View>
  );
}

/** 2. Explore 2-Column Category Grid Skeleton (`app/(tabs)/explore.tsx`) */
export function ExploreGridSkeleton() {
  const { colors } = useTheme();
  return (
    <View style={styles.grid2}>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <View
          key={i}
          style={[
            styles.exploreTile,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View style={styles.rowBetween}>
            <SkeletonBox width={38} height={38} borderRadius={12} />
            <SkeletonBox width={34} height={22} borderRadius={RADIUS.pill} />
          </View>
          <View style={{ gap: 7, marginTop: 14 }}>
            <SkeletonBox width="78%" height={16} borderRadius={RADIUS.xs} />
            <SkeletonBox width="95%" height={12} borderRadius={RADIUS.xs} />
          </View>
        </View>
      ))}
    </View>
  );
}

/** 3. Likes You 2-Column Portrait Grid Skeleton (`app/(tabs)/requests.tsx`) */
export function LikesGridSkeleton() {
  const { colors } = useTheme();
  return (
    <View style={styles.grid2}>
      {[0, 1, 2, 3].map((i) => (
        <View
          key={i}
          style={[
            styles.likeTile,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <SkeletonBox width="100%" height={175} borderRadius={0} />
          <View style={styles.likeTileBody}>
            <SkeletonBox width="68%" height={15} borderRadius={RADIUS.xs} />
            <SkeletonBox width="48%" height={12} borderRadius={RADIUS.xs} />
            <View style={styles.rowGap8}>
              <SkeletonBox width={36} height={36} borderRadius={18} />
              <SkeletonBox width={36} height={36} borderRadius={18} />
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

/** 4. Chats Strip + Thread Rows Skeleton (`app/(tabs)/chats.tsx`) */
export function ChatsListSkeleton() {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 16 }}>
      <View style={styles.rowGap12}>
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={{ alignItems: 'center', gap: 6 }}>
            <SkeletonBox width={66} height={66} borderRadius={33} />
            <SkeletonBox width={46} height={11} borderRadius={RADIUS.xs} />
          </View>
        ))}
      </View>

      <View
        style={[
          styles.listShell,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        {[0, 1, 2, 3, 4].map((i) => (
          <View
            key={i}
            style={[
              styles.chatRow,
              i < 4 && { borderBottomWidth: 1, borderBottomColor: colors.divider },
            ]}
          >
            <SkeletonBox width={58} height={58} borderRadius={29} />
            <View style={{ flex: 1, gap: 7 }}>
              <View style={styles.rowBetween}>
                <SkeletonBox width="45%" height={15} borderRadius={RADIUS.xs} />
                <SkeletonBox width={40} height={11} borderRadius={RADIUS.xs} />
              </View>
              <SkeletonBox width="82%" height={12} borderRadius={RADIUS.xs} />
              <SkeletonBox width={74} height={18} borderRadius={RADIUS.pill} />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

/** 5. Profile Hub Skeleton (`app/(tabs)/profile.tsx`) */
export function ProfileHubSkeleton() {
  const { colors } = useTheme();
  return (
    <View style={styles.pad16Gap14}>
      <View style={{ alignItems: 'center', gap: 10, paddingVertical: 8 }}>
        <SkeletonBox width={116} height={116} borderRadius={58} />
        <SkeletonBox width={150} height={20} borderRadius={RADIUS.xs} />
        <SkeletonBox width={110} height={13} borderRadius={RADIUS.xs} />
        <View style={[styles.rowGap12, { marginTop: 8 }]}>
          <SkeletonBox width={54} height={54} borderRadius={27} />
          <SkeletonBox width={64} height={64} borderRadius={32} />
          <SkeletonBox width={54} height={54} borderRadius={27} />
        </View>
      </View>

      <View style={styles.rowGap10}>
        <SkeletonBox width="48%" height={106} borderRadius={RADIUS.lg} />
        <SkeletonBox width="48%" height={106} borderRadius={RADIUS.lg} />
      </View>

      <View
        style={[
          styles.listShell,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        {[0, 1, 2, 3].map((i) => (
          <View
            key={i}
            style={[
              styles.menuRowSkel,
              i < 3 && { borderBottomWidth: 1, borderBottomColor: colors.divider },
            ]}
          >
            <SkeletonBox width={38} height={38} borderRadius={12} />
            <View style={{ flex: 1, gap: 6 }}>
              <SkeletonBox width="55%" height={14} borderRadius={RADIUS.xs} />
              <SkeletonBox width="38%" height={11} borderRadius={RADIUS.xs} />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

/** 6. Chat Messages Thread Skeleton (`app/chat/[id].tsx`) */
export function ChatMessagesSkeleton() {
  return (
    <View style={styles.chatMsgWrap}>
      <View style={{ alignSelf: 'flex-start', width: '72%' }}>
        <SkeletonBox width="100%" height={54} borderRadius={18} />
      </View>
      <View style={{ alignSelf: 'flex-end', width: '64%' }}>
        <SkeletonBox width="100%" height={46} borderRadius={18} />
      </View>
      <View style={{ alignSelf: 'flex-start', width: '56%' }}>
        <SkeletonBox width="100%" height={68} borderRadius={18} />
      </View>
      <View style={{ alignSelf: 'flex-end', width: '70%' }}>
        <SkeletonBox width="100%" height={50} borderRadius={18} />
      </View>
    </View>
  );
}

/** 7. Support Tickets List Skeleton (`app/support/index.tsx`) */
export function SupportListSkeleton() {
  const { colors } = useTheme();
  return (
    <View style={styles.pad16Gap14}>
      {[0, 1, 2, 3].map((i) => (
        <View
          key={i}
          style={[
            styles.supportCardSkel,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View style={styles.rowBetween}>
            <SkeletonBox width={90} height={14} borderRadius={RADIUS.xs} />
            <SkeletonBox width={68} height={22} borderRadius={RADIUS.pill} />
          </View>
          <SkeletonBox width="78%" height={16} borderRadius={RADIUS.xs} />
          <SkeletonBox width="92%" height={12} borderRadius={RADIUS.xs} />
          <SkeletonBox width="45%" height={11} borderRadius={RADIUS.xs} />
        </View>
      ))}
    </View>
  );
}

/** 8. Plans Screen Skeleton (`app/(tabs)/plans.tsx`) */
export function PlansSkeleton() {
  const { colors } = useTheme();
  return (
    <View style={styles.pad16Gap14}>
      <View style={styles.rowGap8}>
        {[0, 1, 2, 3].map((i) => (
          <SkeletonBox key={i} width={78} height={36} borderRadius={RADIUS.pill} />
        ))}
      </View>

      {[0, 1].map((i) => (
        <View
          key={i}
          style={[
            styles.planCardSkel,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View style={styles.rowBetween}>
            <SkeletonBox width="48%" height={20} borderRadius={RADIUS.xs} />
            <SkeletonBox width={74} height={24} borderRadius={RADIUS.sm} />
          </View>
          <SkeletonBox width="90%" height={13} borderRadius={RADIUS.xs} />
          <SkeletonBox width="84%" height={13} borderRadius={RADIUS.xs} />
          <SkeletonBox width="76%" height={13} borderRadius={RADIUS.xs} />
          <SkeletonBox width="100%" height={46} borderRadius={RADIUS.pill} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  discoverCard: {
    flex: 1,
    borderRadius: 24,
    borderWidth: 1,
    padding: 18,
    justifyContent: 'space-between',
  },
  topBars: {
    opacity: 0.7,
  },
  discoverSpacer: {
    flex: 1,
  },
  discoverFooter: {
    gap: 10,
  },
  grid2: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 12,
  },
  exploreTile: {
    width: '48%',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 14,
  },
  likeTile: {
    width: '48%',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  likeTileBody: {
    padding: 11,
    gap: 8,
  },
  listShell: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  chatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 13,
  },
  pad16Gap14: {
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 14,
  },
  menuRowSkel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  chatMsgWrap: {
    flex: 1,
    padding: 16,
    gap: 14,
  },
  supportCardSkel: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 15,
    gap: 10,
  },
  planCardSkel: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    padding: 18,
    gap: 12,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowGap8: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  rowGap10: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  rowGap12: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
});
