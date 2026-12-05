import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ProviderPills } from "../../entities/token/ProviderPills";
import { reachesAnything, type TokenProvider } from "../../entities/token/providers";
import { tokensQuery, type Token } from "../../entities/token/tokens";
import { client, unwrap } from "../../shared/api/client";
import { useErrorMessage, useT } from "../../shared/i18n";
import { fill } from "../../shared/lib/template";
import { Button, Modal } from "../../shared/ui";

/** A live key's "Providers" button and the dialog that narrows or widens what it reaches. */
export function EditTokenProviders({ token }: { token: Pick<Token, "id" | "label" | "providers"> }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button aria-label={fill(t("providers.scope.editLabel"), { label: token.label })} onClick={() => setOpen(true)}>
        {t("providers.scope.edit")}
      </Button>
      {open && <EditTokenProvidersDialog token={token} onClose={() => setOpen(false)} />}
    </>
  );
}

function EditTokenProvidersDialog({
  token,
  onClose,
}: {
  token: Pick<Token, "id" | "label" | "providers">;
  onClose: () => void;
}) {
  const t = useT();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [providers, setProviders] = useState<TokenProvider[]>(token.providers);
  const save = useMutation({
    mutationFn: (body: TokenProvider[]) =>
      unwrap(
        client.PATCH("/api/me/tokens/{tokenId}/providers", {
          params: { path: { tokenId: token.id } },
          body: { providers: body },
        }),
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: tokensQuery.queryKey });
      onClose();
    },
  });
  const valid = reachesAnything(providers);

  return (
    <Modal
      open
      onClose={onClose}
      title={fill(t("providers.scope.title"), { label: token.label })}
      footer={
        <>
          <Button onClick={onClose}>{t("ui.cancel")}</Button>
          <Button variant="primary" busy={save.isPending} disabled={!valid} onClick={() => save.mutate(providers)}>
            {t("providers.scope.save")}
          </Button>
        </>
      }
    >
      <ProviderPills
        value={providers}
        onChange={setProviders}
        disabled={save.isPending}
        error={valid ? null : t("providers.scope.required")}
      />
      {save.isError && <p role="alert">{errorMessage(save.error)}</p>}
    </Modal>
  );
}
