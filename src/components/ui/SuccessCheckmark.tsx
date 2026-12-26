import React, { useEffect, useRef } from 'react';
import { Animated } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Spacing, makeStyles } from '@/constants/theme';

export function SuccessCheckmark() {
  const { Colors, styles } = useStyles();
  const scale = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(scale, {
        toValue: 1,
        useNativeDriver: true,
        tension: 40,
        friction: 6,
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  return (
    <Animated.View style={[styles.container, { transform: [{ scale }], opacity }]}>
      <Ionicons name="checkmark-sharp" size={48} color={Colors.success} style={styles.icon} />
    </Animated.View>
  );
}

const useStyles = makeStyles(({ Colors, Shadows }) => ({
  container: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: Colors.successSurface,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Spacing.lg,
    ...Shadows.sm,
    // After the spread — `Shadows` declares the border props in both themes.
    borderWidth: 4,
    borderColor: Colors.successBorder,
  },
  icon: {
    marginTop: 2, // optical alignment
  },
}));
