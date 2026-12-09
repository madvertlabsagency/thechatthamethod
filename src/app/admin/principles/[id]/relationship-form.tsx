"use client";
import { useActionState } from "react";
import { Input, Select } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/app/auth-shell";
import { addRelationship, type PState } from "../actions";

export function RelationshipForm({ id }: { id: string }) {
  const [state, action] = useActionState(addRelationship.bind(null, id), undefined as PState);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <label className="sr-only" htmlFor="rel-relation">Relation</label>
      <Select id="rel-relation" name="relation" className="h-9 w-auto text-xs">
        <option value="related">related to</option><option value="contradicts">contradicts</option><option value="supersedes">supersedes</option>
        <option value="prerequisite">prerequisite of</option><option value="extends">extends</option>
      </Select>
      <label className="sr-only" htmlFor="rel-code">Principle code</label>
      <Input id="rel-code" name="code" placeholder="META-SCALE-002" className="h-9 w-44 text-xs" required />
      <SubmitButton size="sm" variant="secondary">Link</SubmitButton>
      <div className="w-full"><FormMessage state={state} /></div>
    </form>
  );
}
