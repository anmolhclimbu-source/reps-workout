"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { newId } from "@/lib/logic";
import { useStore } from "@/lib/store";
import { BODY_PARTS, CATEGORIES, type BodyPart, type Category, type Exercise } from "@/lib/types";

export function ExerciseForm({
  open,
  exercise,
  onClose,
}: {
  open: boolean;
  exercise?: Exercise | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        {open ? <FormBody exercise={exercise} onClose={onClose} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function FormBody({ exercise, onClose }: { exercise?: Exercise | null; onClose: () => void }) {
  const { saveExercise } = useStore();
  const [name, setName] = useState(exercise?.name ?? "");
  const [bodyPart, setBodyPart] = useState<BodyPart>(exercise?.bodyPart ?? "Full Body");
  const [category, setCategory] = useState<Category>(exercise?.category ?? "Other");
  const [error, setError] = useState<string | null>(null);

  return (
    <>
      <DialogHeader>
        <DialogTitle>{exercise ? "Edit exercise" : "New exercise"}</DialogTitle>
      </DialogHeader>
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void saveExercise({
            id: exercise?.id ?? newId(),
            name,
            bodyPart,
            category,
            custom: true,
          })
            .then(onClose)
            .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not save."));
        }}
      >
        <div className="grid gap-1.5">
          <Label htmlFor="ex-name">Name</Label>
          <Input id="ex-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Landmine Press" autoFocus />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="ex-part">Body part</Label>
          <select
            id="ex-part"
            value={bodyPart}
            onChange={(event) => setBodyPart(event.target.value as BodyPart)}
            className="h-11 rounded-lg bg-input px-3"
          >
            {BODY_PARTS.map((part) => (
              <option key={part}>{part}</option>
            ))}
          </select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="ex-cat">Category</Label>
          <select
            id="ex-cat"
            value={category}
            onChange={(event) => setCategory(event.target.value as Category)}
            className="h-11 rounded-lg bg-input px-3"
          >
            {CATEGORIES.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </div>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <Button type="submit" className="h-11 text-base font-semibold">
          Save exercise
        </Button>
      </form>
    </>
  );
}
