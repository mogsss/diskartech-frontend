import SafeStatusBar from '@/components/ui/SafeStatusBar';
import NotificationModal from '@/components/ui/modals/NotificationModal';
import { Colors } from '@/constants/colors';
import { useDarkMode } from '@/hooks/useDarkMode';
import { useEmployerSubscription } from '@/hooks/useEmployerSubscription';
import { BillingCycle } from '@/utils/employerSubscription';
import { JOB_LIMITS, jobQuotaAvailability, jobQuotaUsage } from '@/utils/jobQuota';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { ActivityIndicator, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const pesos = (amount: number) => `₱${(amount / 100).toLocaleString('en-PH', { maximumFractionDigits: 2 })}`;

export default function SubscriptionScreen() {
  const { colors, isDark } = useDarkMode();
  const insets = useSafeAreaInsets();
  const { data, busy, notice, dismissNotice, refresh, checkPayment, checkout } = useEmployerSubscription();
  const [selectedPlan, setSelectedPlan] = useState<'basic' | 'premium'>('premium');
  const [selectedCycle, setSelectedCycle] = useState<BillingCycle>('monthly');
  const pending = data?.payment && ['creating', 'pending'].includes(data.payment.status) ? data.payment : null;
  const cycle = pending?.billing_cycle ?? selectedCycle;
  const active = data?.subscription.plan === 'premium';
  const amount = data?.subscription.prices[cycle];
  const accentText = Colors.primary;
  const accentSurface = isDark ? '#3A2630' : '#FFF1F2';
  const buttonDisabled = busy || !data;
  const annualSavings = data ? Math.max(0, data.subscription.prices.monthly * 12 - data.subscription.prices.annually) : 0;

  return (
    <View className="flex-1" style={{ backgroundColor: colors.background }}>
      <SafeStatusBar />
      <View className="w-full max-w-2xl self-center px-4 pt-2 pb-3 flex-row items-center gap-2">
        <TouchableOpacity onPress={() => router.back()} activeOpacity={0.75} accessibilityRole="button" accessibilityLabel="Back to profile" className="w-12 h-12 items-center justify-center">
          <MaterialIcons name="arrow-back" size={23} color={colors.text} />
        </TouchableOpacity>
        <Text accessibilityRole="header" className="flex-1 text-xl font-bold" style={{ color: colors.text, letterSpacing: -0.5 }}>Subscription plans</Text>
      </View>

      <ScrollView className="flex-1" showsVerticalScrollIndicator={false} contentContainerClassName="w-full max-w-2xl self-center px-4 pt-1 pb-6">
        <View className="rounded-2xl border p-4 mb-3" style={{ backgroundColor: colors.surface, borderColor: colors.border }}>
          {data ? <>
            <View className="flex-row items-center gap-3">
              <MaterialIcons name={active ? 'workspace-premium' : 'layers'} size={26} color={accentText} accessible={false} />
              <View className="flex-1">
                <Text className="text-xs mb-1" style={{ color: colors.textSecondary }}>Your current plan</Text>
                <Text className="text-lg font-bold" style={{ color: colors.text }}>{active ? 'Premium' : 'Basic'}</Text>
                <Text className="text-xs leading-5 mt-1" style={{ color: colors.textSecondary }}>{active && data.subscription.expires_at ? `Valid until ${new Date(data.subscription.expires_at).toLocaleDateString('en-PH', { year: 'numeric', month: 'long', day: 'numeric' })}` : active ? 'Your Premium plan is active.' : 'Your standard employer account.'}</Text>
              </View>
              <View className="rounded-lg px-2 py-1" style={{ backgroundColor: isDark ? '#263449' : '#EEF2F6' }}><Text className="text-xs font-semibold" style={{ color: colors.text }}>{active ? 'Active' : 'Free'}</Text></View>
            </View>
            {active && <Text className="text-xs leading-5 mt-3" style={{ color: colors.textSecondary }}>No automatic renewal. Renewing adds time to your current plan.</Text>}
            {data.subscription.job_quota && <View className="mt-4 pt-3 border-t" style={{ borderColor: colors.border }}>
              <Text className="text-sm font-semibold" style={{ color: colors.text }}>{jobQuotaUsage(data.subscription.job_quota)}</Text>
              {data.subscription.job_quota.active_job_limit !== null && <View className="h-1 rounded-full overflow-hidden mt-3 mb-2" style={{ backgroundColor: isDark ? '#334155' : '#E2E8F0' }}>
                <View style={{ height: 4, borderRadius: 2, backgroundColor: Colors.primary, width: `${Math.min(100, data.subscription.job_quota.active_job_count / data.subscription.job_quota.active_job_limit * 100)}%` }} />
              </View>}
              <Text className="text-xs leading-5 mt-1" style={{ color: colors.textSecondary }}>{jobQuotaAvailability(data.subscription.job_quota)}</Text>
            </View>}
          </> : <View className="flex-row items-center justify-between gap-3">
            <Text className="flex-1 text-sm" style={{ color: colors.textSecondary }}>{busy ? 'Loading subscription…' : 'Subscription details are unavailable.'}</Text>
            {busy ? <ActivityIndicator color={colors.primary} /> : <TouchableOpacity onPress={() => void refresh()} accessibilityRole="button" className="min-h-12 justify-center px-3"><Text className="text-sm font-semibold" style={{ color: accentText }}>Try again</Text></TouchableOpacity>}
          </View>}
        </View>

        <View className="rounded-xl px-3 py-3 mb-6 flex-row items-center gap-2" style={{ backgroundColor: isDark ? '#3B321D' : '#FFFBEB' }}>
          <MaterialIcons name="science" size={19} color={isDark ? '#FCD34D' : '#92400E'} accessible={false} />
          <Text className="flex-1 text-xs leading-5" style={{ color: isDark ? '#FCD34D' : '#92400E' }}>Test checkout only. No real money is charged.</Text>
        </View>

        {pending && <View className="rounded-2xl border p-4 mb-5" style={{ backgroundColor: colors.surface, borderColor: colors.border }}>
          <Text className="text-sm font-semibold" style={{ color: colors.text }}>Payment pending</Text>
          <Text className="text-xs leading-5 mt-1" style={{ color: colors.textSecondary }}>You have an unfinished {pending.billing_cycle === 'monthly' ? 'monthly' : 'annual'} checkout. Resume it or check whether your payment has completed.</Text>
          <View className="flex-row flex-wrap gap-2 mt-3">
            <TouchableOpacity onPress={() => void checkout(pending.billing_cycle)} disabled={busy} accessibilityRole="button" accessibilityState={{ disabled: busy }} className="min-h-12 rounded-xl px-3 justify-center" style={{ backgroundColor: accentSurface, opacity: busy ? 0.5 : 1 }}><Text className="text-xs font-semibold" style={{ color: accentText }}>Resume checkout</Text></TouchableOpacity>
            <TouchableOpacity onPress={() => void checkPayment()} disabled={busy} accessibilityRole="button" accessibilityState={{ disabled: busy }} className="min-h-12 rounded-xl border px-3 justify-center" style={{ borderColor: colors.border, opacity: busy ? 0.5 : 1 }}><Text className="text-xs font-semibold" style={{ color: colors.text }}>Check payment</Text></TouchableOpacity>
          </View>
        </View>}

        <Text accessibilityRole="header" className="text-xl font-bold mb-1 px-1" style={{ color: colors.text, letterSpacing: -0.4 }}>Choose your posting plan</Text>
        <Text className="text-xs leading-5 mb-4 px-1" style={{ color: colors.textSecondary }}>Find the right capacity for your next hire.</Text>
        {(['basic', 'premium'] as const).map(plan => {
          const selected = selectedPlan === plan;
          return <TouchableOpacity key={plan} onPress={() => setSelectedPlan(plan)} disabled={busy} activeOpacity={0.75} accessibilityRole="radio" accessibilityLabel={plan === 'basic' ? 'Basic plan' : 'Premium plan'} accessibilityState={{ checked: selected, disabled: busy }} aria-checked={selected} aria-disabled={busy} className="rounded-2xl p-4 mb-3" style={{ backgroundColor: colors.surface, borderWidth: 1.5, borderColor: selected ? Colors.primary : colors.border, opacity: busy ? 0.6 : 1 }}>
            <View className="flex-row items-center gap-2">
              <MaterialIcons name={selected ? 'radio-button-checked' : 'radio-button-unchecked'} size={21} color={selected ? Colors.primary : colors.textSecondary} accessible={false} />
              <Text className="flex-1 text-base font-bold" style={{ color: colors.text }}>{plan === 'basic' ? 'Basic' : 'Premium'}</Text>
              {data && (active ? plan === 'premium' : plan === 'basic') && <View className="rounded-md px-2 py-1" style={{ backgroundColor: isDark ? '#263449' : '#EEF2F6' }}><Text className="text-[11px] font-semibold" style={{ color: colors.textSecondary }}>Current</Text></View>}
              {plan === 'premium' && <MaterialIcons name="workspace-premium" size={25} color={Colors.primary} accessible={false} />}
            </View>
            <View className="flex-row flex-wrap items-baseline gap-1 mt-3 mb-3">
              <Text style={{ fontSize: plan === 'premium' ? 30 : 22, lineHeight: plan === 'premium' ? 40 : 31, fontWeight: '700', letterSpacing: -0.7, color: colors.text }}>{plan === 'basic' ? 'Free' : amount !== undefined ? pesos(amount) : '—'}</Text>
              <Text className="text-xs" style={{ color: colors.textSecondary }}>{plan === 'basic' ? 'No payment needed' : `/ ${cycle === 'monthly' ? 'month' : 'year'}`}</Text>
            </View>
            <View className="flex-row items-start gap-2">
              <MaterialIcons name="check" size={18} color={Colors.primary} accessible={false} />
              <Text className="flex-1 text-sm leading-5" style={{ color: colors.text }}>{plan === 'premium' ? 'Unlimited active job posts' : `Up to ${JOB_LIMITS.basic} active job posts`}</Text>
            </View>
            {plan === 'premium' ? <View className="flex-row items-start gap-2 mt-2"><MaterialIcons name="check" size={18} color={Colors.primary} accessible={false} /><Text className="flex-1 text-sm leading-5" style={{ color: colors.text }}>Featured in students’ For You feed</Text></View> : <Text className="text-xs leading-5 mt-2" style={{ color: colors.textSecondary }}>Closing a job post frees up a slot.</Text>}
          </TouchableOpacity>;
        })}

        {selectedPlan === 'premium' && <View className="mt-2">
          <Text accessibilityRole="header" className="text-sm font-semibold mb-3 px-1" style={{ color: colors.text }}>Choose your duration</Text>
          <View>
            <View className="flex-row gap-1 border rounded-2xl p-1" style={{ backgroundColor: isDark ? '#263449' : '#EEF2F6', borderColor: colors.border }}>
              {(['monthly', 'annually'] as const).map(option => <TouchableOpacity key={option} onPress={() => setSelectedCycle(option)} disabled={busy || !!pending} activeOpacity={0.75} accessibilityRole="radio" accessibilityLabel={option === 'monthly' ? 'Monthly billing' : 'Annual billing'} accessibilityState={{ checked: cycle === option, disabled: busy || !!pending }} aria-checked={cycle === option} aria-disabled={busy || !!pending} className="flex-1 min-h-12 rounded-xl px-3 py-3 items-center justify-center" style={{ backgroundColor: cycle === option ? Colors.primary : 'transparent', opacity: busy ? 0.5 : 1 }}>
                <Text className="text-sm font-semibold" style={{ color: cycle === option ? '#FFFFFF' : colors.text }}>{option === 'monthly' ? 'Monthly' : 'Annually'}</Text>
                <Text className="text-xs mt-1" style={{ color: cycle === option ? '#FFFFFF' : colors.textSecondary }}>{data ? pesos(data.subscription.prices[option]) : '…'}</Text>
              </TouchableOpacity>)}
            </View>
            {cycle === 'annually' && annualSavings > 0 && <Text className="text-xs leading-5 mt-3" style={{ color: isDark ? '#86EFAC' : '#166534' }}>Save {pesos(annualSavings)} compared with 12 monthly payments.</Text>}
            <Text className="text-xs leading-5 mt-3 px-1" style={{ color: colors.textSecondary }}>{pending ? 'Duration is fixed for your unfinished checkout.' : 'One-time payment. No automatic renewal.'}</Text>
          </View>
        </View>}

        {selectedPlan === 'basic' && active && <Text className="text-xs leading-5 mt-2 px-1" style={{ color: colors.textSecondary }}>Your Premium plan remains active until it expires. Selecting Basic does not cancel the time you already paid for.</Text>}
      </ScrollView>

      <View className="border-t" style={{ backgroundColor: colors.surface, borderColor: colors.border, paddingBottom: Math.max(insets.bottom, 12) }}>
        <View className="w-full max-w-2xl self-center px-4 pt-3">
          <View className="flex-row items-center justify-between gap-3 mb-3">
            <Text className="text-xs" style={{ color: colors.textSecondary }}>{selectedPlan === 'basic' ? 'Basic plan' : `Premium · ${cycle === 'monthly' ? 'Monthly' : 'Annually'}`}</Text>
            <Text className="text-lg font-bold" style={{ color: colors.text }}>{selectedPlan === 'basic' ? 'Free' : amount !== undefined ? pesos(amount) : '—'}</Text>
          </View>
          <TouchableOpacity onPress={() => selectedPlan === 'basic' ? router.back() : void checkout(cycle)} disabled={buttonDisabled} accessibilityRole="button" accessibilityState={{ disabled: buttonDisabled, busy }} activeOpacity={0.75} className="min-h-12 rounded-xl py-3.5 px-4 items-center justify-center" style={{ backgroundColor: Colors.primary, opacity: buttonDisabled ? 0.5 : 1 }}>
            {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text className="text-sm font-semibold text-white text-center">{selectedPlan === 'basic' ? 'Back to profile' : pending ? 'Resume checkout' : active ? 'Renew Premium' : 'Continue to checkout'}</Text>}
          </TouchableOpacity>
          <Text className="text-[11px] text-center leading-5 mt-2" style={{ color: colors.textSecondary }}>{selectedPlan === 'premium' ? 'Activates after payment is confirmed through PayMongo.' : 'Continue with your existing account.'}</Text>
        </View>
      </View>

      <NotificationModal visible={!!notice} title={notice?.title ?? ''} message={notice?.message ?? ''} iconName={notice?.title === 'Payment confirmed' ? 'check-circle-outline' : 'info-outline'} onPrimaryPress={dismissNotice} />
    </View>
  );
}
