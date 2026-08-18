import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';

import { Action, Field, TextWell } from '../components/FormKit';
import { AddNewTile } from '../components/AddNewTile';
import { Entry, EntryEmpty, EntryStack } from '../components/EntryList';
import { categoryVars } from '../lib/categoryStyle';
import { tintForCategory } from '../lib/categoryTint';
import {
  isPosError,
  listCategories,
  listItems,
  reorderCategories,
  saveCategory,
  setCategoryActive,
} from '../lib/ipc';
import type { CategoryRecord } from '../lib/ipc';
import { useActingUserId } from '../lib/session';

/*
 * Categories (FR-016, FR-017, FR-025).
 * design-plan-002.md §A.1.1, §A.1.3, §A.1.5 — Pass A, APPROVED 2026-08-15.
 *
 * ---------------------------------------------------------------------------
 * REORDER IS TWO TEXT BUTTONS, NOT DRAG (§A.1.3)
 * ---------------------------------------------------------------------------
 * Drag on an entry under a thumb, on a glossy panel, with no hover state to
 * telegraph the drop target, is a poor affordance and an unrecoverable one —
 * the list reorders and there is no undo. `أعلى` / `أسفل` is one tap, obvious,
 * and reversible, and it reuses the verb-pair grammar `QtyStepper` already
 * established with `أكثر` / `أقل`.
 *
 * The first entry's `أعلى` and the last entry's `أسفل` are disabled IN PLACE
 * rather than removed, so the buttons beside them do not move.
 *
 * ---------------------------------------------------------------------------
 * THE CATEGORY COLOUR PREVIEW (§A.1.5)
 * ---------------------------------------------------------------------------
 * The ramp has eight keyed entries and the token surface is closed; an
 * administrator-created category gets the designed neutral plate (T027). The
 * form shows **the plate the till will actually use**, live, so that limitation
 * is surfaced at the moment the category is created rather than discovered at
 * the till.
 */

const SCREEN: CSSProperties = { backgroundColor: 'var(--color-surface)' };

const FORM: CSSProperties = {
  padding: 'var(--space-7)',
  maxInlineSize: 'var(--size-panel-inline)',
  gap: 'var(--space-5)',
};

const PREVIEW: CSSProperties = {
  blockSize: 'var(--size-touch-card)',
  backgroundColor: 'var(--cat)',
  color: 'var(--cat-ink)',
  padding: 'var(--space-4)',
};

type Editing = { id: string | null; name: string } | null;

export function CategoriesScreen() {
  const userId = useActingUserId();
  const [categories, setCategories] = useState<CategoryRecord[] | null>(null);
  const [counts, setCounts] = useState<Map<string, number>>(new Map());
  const [editing, setEditing] = useState<Editing>(null);
  const [refusal, setRefusal] = useState<string | undefined>();

  const load = async () => {
    const [rows, items] = await Promise.all([listCategories(true), listItems(true)]);
    setCategories(rows);
    const map = new Map<string, number>();
    for (const item of items) {
      map.set(item.categoryId, (map.get(item.categoryId) ?? 0) + 1);
    }
    setCounts(map);
  };

  useEffect(() => {
    void load();
  }, []);

  const move = async (index: number, direction: -1 | 1) => {
    if (!categories) return;
    const next = [...categories];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target]!, next[index]!];
    setCategories(next);
    await reorderCategories(next.map((c) => c.id), userId);
    await load();
  };

  const save = async () => {
    if (!editing) return;
    if (editing.name.trim() === '') {
      setRefusal('اكتب اسم القسم.');
      return;
    }
    try {
      await saveCategory(
        {
          id: editing.id,
          name: editing.name.trim(),
          displayOrder: editing.id
            ? (categories?.find((c) => c.id === editing.id)?.displayOrder ?? 1)
            : (categories?.length ?? 0) + 1,
        },
        userId,
      );
      setEditing(null);
      setRefusal(undefined);
      await load();
    } catch (error) {
      setRefusal(isPosError(error) ? error.message : 'تعذّر حفظ القسم.');
    }
  };

  const toggle = async (category: CategoryRecord) => {
    await setCategoryActive(category.id, !category.isActive, userId);
    await load();
  };

  if (editing) {
    // The form REPLACES the stack in the same region — no overlay, so nothing
    // needs a shadow to lift it or a backdrop to dim behind it (§A.1.2).
    const previewId = editing.id ?? 'new';
    return (
      <div className="flex h-full flex-col" style={SCREEN} data-screen="category-form">
        <div className="flex flex-col" style={FORM}>
          <Field label="اسم القسم" refusal={refusal}>
            <TextWell
              name="category-name"
              value={editing.name}
              onChange={(name) => setEditing({ ...editing, name })}
              focused
            />
          </Field>

          {/* §A.1.5 — the plate the till will actually show. */}
          <div className="flex flex-col" style={{ gap: 'var(--space-2)' }}>
            <span
              className="font-body text-footer-label"
              style={{ color: 'var(--color-ink-muted)' }}
            >
              {/* T034 — one sentence now, not two. Feature 001 had to warn
                * that a newly created category would take the neutral plate,
                * because only eight slugs had a colour. Every category has a
                * tint now, so there is nothing to warn about. */}
              لون القسم على شاشة البيع
            </span>
            <div
              data-figure="category-preview"
              data-tint={tintForCategory(previewId)}
              className="flex items-end"
              style={{ ...categoryVars(previewId), ...PREVIEW }}
            >
              <span className="font-display text-card-name">
                {editing.name || 'اسم القسم'}
              </span>
            </div>
          </div>

          <div className="flex" style={{ gap: 'var(--space-3)' }}>
            <Action name="save-category" label="حفظ" onClick={() => void save()} />
            <Action
              name="cancel-category"
              label="إلغاء"
              variant="quiet"
              onClick={() => {
                setEditing(null);
                setRefusal(undefined);
              }}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-hidden" style={SCREEN} data-screen="categories">
      <div className="flex shrink-0 items-center" style={{ padding: 'var(--space-5)' }}>
        <Action
          name="new-category"
          label="قسم جديد"
          onClick={() => setEditing({ id: null, name: '' })}
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {categories === null ? null : categories.length === 0 ? (
          <EntryEmpty message="لا توجد أقسام بعد. ابدأ بإضافة قسم." />
        ) : (
          <EntryStack>
            <AddNewTile
              name="add-category-tile"
              label="أضف قسمًا جديدًا"
              onClick={() => setEditing({ id: null, name: '' })}
            />
            {categories.map((category, index) => (
              <Entry
                key={category.id}
                name={category.id}
                label={category.name}
                detail={counts.get(category.id) ?? 0}
                isActive={category.isActive}
                edgeColor={`var(--color-tint-${tintForCategory(category.id)})`}
                onSelect={() => setEditing({ id: category.id, name: category.name })}
              >
                <Action
                  name={`up-${category.id}`}
                  label="أعلى"
                  variant="quiet"
                  disabled={index === 0}
                  onClick={() => void move(index, -1)}
                />
                <Action
                  name={`down-${category.id}`}
                  label="أسفل"
                  variant="quiet"
                  disabled={index === categories.length - 1}
                  onClick={() => void move(index, 1)}
                />
                <Action
                  name={`toggle-${category.id}`}
                  label={category.isActive ? 'إيقاف' : 'تفعيل'}
                  variant="quiet"
                  fixed
                  onClick={() => void toggle(category)}
                />
              </Entry>
            ))}
          </EntryStack>
        )}
      </div>
    </div>
  );
}
