/**
 * MemoryActionSheet — cinematic lifecycle-aware action sheet.
 * Long-pressing a memory card opens this sheet, which adapts its actions
 * to the memory's lifecycle state and the viewer's relationship to it.
 */
import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Modal,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  useDeleteDraftTour,
  useRecordReceivedJourney,
  useRemoveCreatedTourFromLibrary,
  useRemoveReceivedTourFromLibrary,
  useWithdrawTour,
} from "@workspace/api-client-react";

export type MemoryActionSheetKind =
  | "creator-draft"
  | "creator-waiting"
  | "creator-begun"
  | "receiver-unopened"
  | "receiver-in-progress"
  | "receiver-completed";

type ConfirmStage =
  | "actions"
  | "confirm-delete"
  | "confirm-withdraw"
  | "confirm-remove-creator"
  | "confirm-remove-receiver";

export interface MemoryActionSheetProps {
  visible: boolean;
  onClose: () => void;
  kind: MemoryActionSheetKind;
  tourId: number;
  receivedTourId?: number;
  tourTitle: string;
  tourCode?: string;
  onActionComplete: () => void;
}

export function MemoryActionSheet({
  visible,
  onClose,
  kind,
  tourId,
  receivedTourId,
  tourTitle,
  tourCode,
  onActionComplete,
}: MemoryActionSheetProps) {
  const insets = useSafeAreaInsets();
  const slideAnim = useRef(new Animated.Value(400)).current;
  const overlayAnim = useRef(new Animated.Value(0)).current;
  const [stage, setStage] = useState<ConfirmStage>("actions");
  const [busy, setBusy] = useState(false);

  const deleteDraft = useDeleteDraftTour();
  const withdrawTour = useWithdrawTour();
  const removeCreated = useRemoveCreatedTourFromLibrary();
  const removeReceived = useRemoveReceivedTourFromLibrary();
  const recordReceived = useRecordReceivedJourney();

  useEffect(() => {
    if (visible) {
      setStage("actions");
      setBusy(false);
      Animated.parallel([
        Animated.spring(slideAnim, {
          toValue: 0,
          useNativeDriver: true,
          damping: 24,
          stiffness: 240,
          mass: 0.85,
        }),
        Animated.timing(overlayAnim, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: 400,
          duration: 220,
          useNativeDriver: true,
        }),
        Animated.timing(overlayAnim, {
          toValue: 0,
          duration: 180,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible, overlayAnim, slideAnim]);

  function dismiss() {
    setStage("actions");
    onClose();
  }

  // ── Navigation actions ────────────────────────────────────────────────────

  function goContinueBuilding() {
    dismiss();
    router.push({
      pathname: "/(tabs)/create/waypoints",
      params: { tourId, tourCode, isEditMode: "true" },
    });
  }

  function goPreviewJourney() {
    dismiss();
    router.push({ pathname: "/(tabs)/create/preview", params: { tourId } });
  }

  function goShareJourney() {
    dismiss();
    if (tourCode) {
      Share.share({
        message: `I made a journey for you on Lumora — enter code: ${tourCode}`,
        title: tourTitle,
      });
    }
  }

  function goPreviewAgain() {
    dismiss();
    router.push({
      pathname: "/(tabs)/create/preview",
      params: { tourId, returnToWaiting: "true" },
    });
  }

  function goReplayJourney() {
    dismiss();
    if (tourCode) {
      router.push({
        pathname: "/(tabs)/receive/reopen",
        params: { code: tourCode, title: tourTitle },
      });
    }
  }

  function goViewScrapbook() {
    dismiss();
    router.push({
      pathname: "/(tabs)/create/archive",
      params: { tourId, tourCode },
    });
  }

  function goCreateRecap() {
    dismiss();
    if (tourCode) {
      router.push({
        pathname: "/(tabs)/receive/reopen",
        params: { code: tourCode, title: tourTitle, recap: "true" },
      });
    }
  }

  function goBeginJourney() {
    dismiss();
    recordReceived.mutate({ tourId, data: { isStarted: true } });
    if (tourCode) {
      router.push({
        pathname: "/(tabs)/receive/reopen",
        params: { code: tourCode, title: tourTitle },
      });
    }
  }

  function goPreviewInvitation() {
    dismiss();
    if (tourCode) {
      router.push({
        pathname: "/(tabs)/receive/reopen",
        params: { code: tourCode, title: tourTitle, dest: "invitation" },
      });
    }
  }

  function goResumeJourney() {
    dismiss();
    if (tourCode) {
      router.push({
        pathname: "/(tabs)/receive/reopen",
        params: { code: tourCode, title: tourTitle },
      });
    }
  }

  // ── Destructive actions ───────────────────────────────────────────────────

  async function confirmDeleteDraft() {
    setBusy(true);
    try {
      await deleteDraft.mutateAsync({ id: tourId });
      onActionComplete();
      dismiss();
    } catch {
      setBusy(false);
    }
  }

  async function confirmWithdraw() {
    setBusy(true);
    try {
      await withdrawTour.mutateAsync({ id: tourId });
      onActionComplete();
      dismiss();
    } catch {
      setBusy(false);
    }
  }

  async function confirmRemoveCreator() {
    setBusy(true);
    try {
      await removeCreated.mutateAsync({ tourId });
      onActionComplete();
      dismiss();
    } catch {
      setBusy(false);
    }
  }

  async function confirmRemoveReceiver() {
    if (!receivedTourId) return;
    setBusy(true);
    try {
      await removeReceived.mutateAsync({ receivedTourId });
      onActionComplete();
      dismiss();
    } catch {
      setBusy(false);
    }
  }

  // ── Render ────────────────────────────────────────────────────────────────

  const pb = insets.bottom + 20;

  return (
    <Modal
      transparent
      visible={visible}
      animationType="none"
      onRequestClose={dismiss}
      statusBarTranslucent
    >
      <TouchableWithoutFeedback onPress={dismiss}>
        <Animated.View style={[styles.overlay, { opacity: overlayAnim }]} />
      </TouchableWithoutFeedback>

      <Animated.View
        style={[
          styles.sheet,
          { paddingBottom: pb, transform: [{ translateY: slideAnim }] },
        ]}
      >
        <View style={styles.handle} />

        <Text style={styles.sheetTitle} numberOfLines={2}>
          {tourTitle}
        </Text>

        {stage === "actions" && (
          <ActionsPane
            kind={kind}
            onContinueBuilding={goContinueBuilding}
            onPreviewJourney={goPreviewJourney}
            onShareJourney={goShareJourney}
            onPreviewAgain={goPreviewAgain}
            onReplayJourney={goReplayJourney}
            onViewScrapbook={goViewScrapbook}
            onCreateRecap={goCreateRecap}
            onBeginJourney={goBeginJourney}
            onPreviewInvitation={goPreviewInvitation}
            onResumeJourney={goResumeJourney}
            onDeleteDraft={() => setStage("confirm-delete")}
            onWithdrawJourney={() => setStage("confirm-withdraw")}
            onRemoveFromLibrary={() =>
              setStage(
                kind === "creator-begun"
                  ? "confirm-remove-creator"
                  : "confirm-remove-receiver"
              )
            }
          />
        )}

        {stage === "confirm-delete" && (
          <ConfirmPane
            title="Delete this draft?"
            body={
              "This memory was never shared with anyone.\nDeleting it is permanent."
            }
            confirmLabel="Delete Draft"
            cancelLabel="Keep It"
            confirmColor="#E84855"
            busy={busy}
            onConfirm={confirmDeleteDraft}
            onCancel={() => setStage("actions")}
          />
        )}

        {stage === "confirm-withdraw" && (
          <ConfirmPane
            title="Withdraw this journey?"
            body={
              "This journey hasn't been discovered yet.\nWithdrawing it will invalidate the code\nand remove access for everyone."
            }
            confirmLabel="Withdraw Journey"
            cancelLabel="Keep Journey"
            confirmColor="#FF9F1C"
            busy={busy}
            onConfirm={confirmWithdraw}
            onCancel={() => setStage("actions")}
          />
        )}

        {stage === "confirm-remove-creator" && (
          <ConfirmPane
            title="Remove from your library?"
            body={
              "This will hide it from your library.\nYour recipient's access remains\ncompletely untouched."
            }
            confirmLabel="Remove From My Library"
            cancelLabel="Keep It"
            confirmColor="#8B4EC2"
            busy={busy}
            onConfirm={confirmRemoveCreator}
            onCancel={() => setStage("actions")}
          />
        )}

        {stage === "confirm-remove-receiver" && (
          <ConfirmPane
            title="Remove from your library?"
            body={
              "This will hide it from your library.\nYou can still replay it by entering\nthe code again."
            }
            confirmLabel="Remove From My Library"
            cancelLabel="Keep It"
            confirmColor="#219F99"
            busy={busy}
            onConfirm={confirmRemoveReceiver}
            onCancel={() => setStage("actions")}
          />
        )}
      </Animated.View>
    </Modal>
  );
}

// ── ActionsPane ───────────────────────────────────────────────────────────────

interface ActionsPaneProps {
  kind: MemoryActionSheetKind;
  onContinueBuilding: () => void;
  onPreviewJourney: () => void;
  onShareJourney: () => void;
  onPreviewAgain: () => void;
  onReplayJourney: () => void;
  onViewScrapbook: () => void;
  onCreateRecap: () => void;
  onBeginJourney: () => void;
  onPreviewInvitation: () => void;
  onResumeJourney: () => void;
  onDeleteDraft: () => void;
  onWithdrawJourney: () => void;
  onRemoveFromLibrary: () => void;
}

function ActionsPane({
  kind,
  onContinueBuilding,
  onPreviewJourney,
  onShareJourney,
  onPreviewAgain,
  onReplayJourney,
  onViewScrapbook,
  onCreateRecap,
  onBeginJourney,
  onPreviewInvitation,
  onResumeJourney,
  onDeleteDraft,
  onWithdrawJourney,
  onRemoveFromLibrary,
}: ActionsPaneProps) {
  if (kind === "creator-draft") {
    return (
      <View style={styles.actions}>
        <ActionButton
          icon="edit-3"
          label="Continue Building"
          onPress={onContinueBuilding}
        />
        <ActionButton
          icon="play-circle"
          label="Preview Journey"
          onPress={onPreviewJourney}
        />
        <View style={styles.separator} />
        <ActionButton
          icon="trash-2"
          label="Delete Draft"
          onPress={onDeleteDraft}
          destructive
          destructiveColor="#E84855"
        />
      </View>
    );
  }

  if (kind === "creator-waiting") {
    return (
      <View style={styles.actions}>
        <ActionButton
          icon="share-2"
          label="Share Journey"
          onPress={onShareJourney}
        />
        <ActionButton
          icon="eye"
          label="Preview Again"
          onPress={onPreviewAgain}
        />
        <View style={styles.separator} />
        <ActionButton
          icon="x-circle"
          label="Withdraw Journey"
          onPress={onWithdrawJourney}
          destructive
          destructiveColor="#FF9F1C"
        />
      </View>
    );
  }

  if (kind === "creator-begun") {
    return (
      <View style={styles.actions}>
        <ActionButton
          icon="play-circle"
          label="Replay Journey"
          onPress={onReplayJourney}
        />
        <ActionButton
          icon="book-open"
          label="View Scrapbook"
          onPress={onViewScrapbook}
        />
        <View style={styles.separator} />
        <ActionButton
          icon="archive"
          label="Remove From My Library"
          onPress={onRemoveFromLibrary}
          destructive
          destructiveColor="#C08EF0"
        />
      </View>
    );
  }

  if (kind === "receiver-unopened") {
    return (
      <View style={styles.actions}>
        <ActionButton
          icon="compass"
          label="Begin Journey"
          onPress={onBeginJourney}
          destructive
          destructiveColor="#E84855"
        />
        <ActionButton
          icon="eye"
          label="Preview Invitation"
          onPress={onPreviewInvitation}
        />
        <View style={styles.separator} />
        <ActionButton
          icon="archive"
          label="Remove From My Library"
          onPress={onRemoveFromLibrary}
          destructive
          destructiveColor="#3ECFC7"
        />
      </View>
    );
  }

  if (kind === "receiver-in-progress") {
    return (
      <View style={styles.actions}>
        <ActionButton
          icon="compass"
          label="Resume Journey"
          onPress={onResumeJourney}
        />
        <View style={styles.separator} />
        <ActionButton
          icon="archive"
          label="Remove From My Library"
          onPress={onRemoveFromLibrary}
          destructive
          destructiveColor="#3ECFC7"
        />
      </View>
    );
  }

  // receiver-completed
  return (
    <View style={styles.actions}>
      <ActionButton
        icon="play-circle"
        label="Replay Journey"
        onPress={onReplayJourney}
      />
      <ActionButton
        icon="film"
        label="Create Recap"
        onPress={onCreateRecap}
      />
      <View style={styles.separator} />
      <ActionButton
        icon="archive"
        label="Remove From My Library"
        onPress={onRemoveFromLibrary}
        destructive
        destructiveColor="#3ECFC7"
      />
    </View>
  );
}

// ── ActionButton ──────────────────────────────────────────────────────────────

function ActionButton({
  icon,
  label,
  onPress,
  destructive = false,
  destructiveColor,
}: {
  icon: React.ComponentProps<typeof Feather>["name"];
  label: string;
  onPress: () => void;
  destructive?: boolean;
  destructiveColor?: string;
}) {
  const color = destructive
    ? destructiveColor ?? "#E84855"
    : "rgba(255,255,255,0.78)";
  const bg = destructive
    ? `${destructiveColor ?? "#E84855"}12`
    : "rgba(255,255,255,0.055)";
  const border = destructive
    ? `${destructiveColor ?? "#E84855"}22`
    : "rgba(255,255,255,0.09)";

  return (
    <TouchableOpacity
      style={[styles.actionBtn, { backgroundColor: bg, borderColor: border }]}
      onPress={onPress}
      activeOpacity={0.72}
    >
      <Feather name={icon} size={17} color={color} />
      <Text style={[styles.actionLabel, { color }]}>{label}</Text>
    </TouchableOpacity>
  );
}

// ── ConfirmPane ───────────────────────────────────────────────────────────────

function ConfirmPane({
  title,
  body,
  confirmLabel,
  cancelLabel,
  confirmColor,
  busy,
  onConfirm,
  onCancel,
}: {
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
  confirmColor: string;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <View style={styles.confirmPane}>
      <Text style={styles.confirmTitle}>{title}</Text>
      <Text style={styles.confirmBody}>{body}</Text>

      <View style={styles.confirmButtons}>
        <TouchableOpacity
          style={styles.cancelBtn}
          onPress={onCancel}
          disabled={busy}
          activeOpacity={0.72}
        >
          <Text style={styles.cancelLabel}>{cancelLabel}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.confirmBtn,
            { backgroundColor: confirmColor, borderColor: `${confirmColor}40` },
          ]}
          onPress={onConfirm}
          disabled={busy}
          activeOpacity={0.78}
        >
          {busy ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <Text style={styles.confirmLabel}>{confirmLabel}</Text>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(4,2,8,0.78)",
  },
  sheet: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "#0E0815",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
    paddingHorizontal: 20,
    paddingTop: 14,
    shadowColor: "#000",
    shadowOpacity: 0.55,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: -8 },
    elevation: 20,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.15)",
    alignSelf: "center",
    marginBottom: 20,
  },
  sheetTitle: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    color: "rgba(255,255,255,0.3)",
    letterSpacing: 0.2,
    marginBottom: 18,
    paddingHorizontal: 4,
  },

  actions: {
    gap: 8,
    marginBottom: 8,
  },
  actionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 15,
    paddingHorizontal: 18,
  },
  actionLabel: {
    fontSize: 15,
    fontFamily: "Inter_500Medium",
  },
  separator: {
    height: 1,
    backgroundColor: "rgba(255,255,255,0.07)",
    marginVertical: 4,
    marginHorizontal: 4,
  },

  confirmPane: {
    gap: 0,
    marginBottom: 8,
  },
  confirmTitle: {
    fontSize: 17,
    fontFamily: "Inter_600SemiBold",
    color: "rgba(255,255,255,0.82)",
    marginBottom: 10,
    paddingHorizontal: 4,
  },
  confirmBody: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.38)",
    lineHeight: 21,
    marginBottom: 24,
    paddingHorizontal: 4,
  },
  confirmButtons: {
    gap: 10,
  },
  cancelBtn: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
    paddingVertical: 15,
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.04)",
  },
  cancelLabel: {
    fontSize: 15,
    fontFamily: "Inter_500Medium",
    color: "rgba(255,255,255,0.5)",
  },
  confirmBtn: {
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 15,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 52,
  },
  confirmLabel: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    color: "#fff",
  },
});
