'use client';

import { useActionState } from 'react';
import { Ban } from 'lucide-react';
import { revokeTokenAction, type ActionResult } from '../actions';

export function RevokeTokenButton({
  electionId,
  tokenId,
}: {
  electionId: string;
  tokenId: string;
}) {
  const [state, formAction, isPending] = useActionState<ActionResult, FormData>(
    revokeTokenAction.bind(null, electionId, tokenId),
    {}
  );

  return (
    <form action={formAction}>
      {state.error && <span className="mr-2 text-[11px] text-red-600">{state.error}</span>}
      <button
        type="submit"
        disabled={isPending}
        className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-500/10 disabled:opacity-60"
      >
        <Ban className="h-3 w-3" />
        Cabut
      </button>
    </form>
  );
}
