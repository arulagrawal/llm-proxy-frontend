import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { myAccountsQuery, poolQuery, type MyAccount } from "../../entities/pool/pool";
import { client, unwrap } from "../../shared/api/client";
import { useErrorMessage, useT } from "../../shared/i18n";
import { fill } from "../../shared/lib/template";
import { Button, Modal, Toggle } from "../../shared/ui";
import styles from "./MyAccountControls.module.css";

/** What changing one's own account touches: the list itself and the pool's view of it. */
function useRefreshAccounts() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([myAccountsQuery, poolQuery].map((query) => queryClient.invalidateQueries({ queryKey: query.queryKey })));
}

/** The enable switch and the remove button of an account the caller owns. */
export function MyAccountControls({ account, name }: { account: MyAccount; name: string }) {
  const t = useT();
  const errorMessage = useErrorMessage();
  const refresh = useRefreshAccounts();
  const [removing, setRemoving] = useState(false);
  const update = useMutation({
    mutationFn: (disabled: boolean) =>
      unwrap(
        client.PATCH("/api/me/accounts/{accountId}", { params: { path: { accountId: account.id } }, body: { disabled } }),
      ),
    onSettled: refresh,
  });

  return (
    <div className={styles.controls}>
      <Toggle
        label={t("myAccounts.enabled")}
        checked={!account.disabled}
        disabled={update.isPending}
        onChange={(enabled) => update.mutate(!enabled)}
      />
      <Button aria-label={fill(t("myAccounts.removeLabel"), { name })} onClick={() => setRemoving(true)}>
        {t("myAccounts.remove")}
      </Button>
      {update.isError && <p role="alert">{errorMessage(update.error)}</p>}
      {removing && <RemoveDialog account={account} name={name} onClose={() => setRemoving(false)} />}
    </div>
  );
}

function RemoveDialog({ account, name, onClose }: { account: MyAccount; name: string; onClose: () => void }) {
  const t = useT();
  const errorMessage = useErrorMessage();
  const refresh = useRefreshAccounts();
  // A destructive confirmation opens on the safe choice.
  const cancelRef = useRef<HTMLButtonElement>(null);
  const remove = useMutation({
    mutationFn: () => unwrap(client.DELETE("/api/me/accounts/{accountId}", { params: { path: { accountId: account.id } } })),
    onSuccess: async () => {
      await refresh();
      onClose();
    },
  });
  return (
    <Modal
      open
      onClose={onClose}
      initialFocus={cancelRef}
      title={fill(t("myAccounts.removeTitle"), { name })}
      footer={
        <>
          <Button ref={cancelRef} onClick={onClose}>
            {t("ui.cancel")}
          </Button>
          <Button variant="danger" busy={remove.isPending} onClick={() => remove.mutate()}>
            {t("myAccounts.removeConfirm")}
          </Button>
        </>
      }
    >
      <p>{fill(t("myAccounts.removeBody"), { name })}</p>
      {remove.isError && <p role="alert">{errorMessage(remove.error)}</p>}
    </Modal>
  );
}
