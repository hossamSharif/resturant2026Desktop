import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';

import { Action, Field, NumberWell, TextWell } from '../components/FormKit';
import { AddNewTile } from '../components/AddNewTile';
import { EntryEmpty } from '../components/EntryList';
import { DishCard, DishGrid } from '../components/DishGrid';
import { CategoryMedia } from '../components/CategoryMedia';
import { FloatingKeypad } from '../components/FloatingKeypad';
import { ImageSlot } from '../components/ImageSlot';
import { PLATE, categoryVars } from '../lib/categoryStyle';
import { Amount } from '../components/Amount';
import {
  getDataDirectory,
  isPosError,
  listCategories,
  listItems,
  resolveImage,
  saveItem,
  setItemActive,
  setItemAvailable,
  storeImage,
} from '../lib/ipc';
import type { CategoryRecord, ItemRecord } from '../lib/ipc';
import { useActingUserId } from '../lib/session';

/*
 * Items (FR-018, FR-019, FR-020, FR-022, FR-025, FR-093b).
 * design-plan-002.md §A.1.1, §A.1.2, §A.3 — Pass A, APPROVED 2026-08-15.
 *
 * §A.2.3 named this the screen at real risk of reading as a data table, because
 * it is the only list here that will routinely hold 70+ entries and the eye
 * starts looking for columns at that length. Two things hold it apart, and both
 * are load-bearing rather than decorative:
 *
 *   - the category edge on every entry, so the stack reads as bands of colour
 *     rather than as rows;
 *   - one-line truncation, so no entry is ever taller than its neighbour.
 *
 * ---------------------------------------------------------------------------
 * THE CATEGORY FIELD IS A PLATE ROW, NOT A SELECT (§A.3, Change 2)
 * ---------------------------------------------------------------------------
 * A native `<select>` is a control whose affordance is a glyph — which fails
 * FR-098 outright — and whose open state is an OS-drawn list this design system
 * does not control: on Windows it arrives with rounded corners and a shadow,
 * breaking two of §0's absolutes at once.
 *
 * So the administrator taps the actual category plate, the same tiles the till
 * band shows. The selected one lights its ramp value while the others sit at
 * counter tone — the band's own selection grammar, reused.
 */

const SCREEN: CSSProperties = { backgroundColor: 'var(--color-surface)' };

const FORM: CSSProperties = {
  padding: 'var(--space-7)',
  gap: 'var(--space-5)',
};

const PLATE_TILE: CSSProperties = {
  minInlineSize: 'var(--size-touch-card)',
  blockSize: 'var(--size-touch-action)',
  paddingInline: 'var(--space-4)',
};

const PLATE_UNSELECTED: CSSProperties = {
  ...PLATE_TILE,
  backgroundColor: 'var(--color-surface)',
  color: 'var(--color-ink)',
  borderBlockEndWidth: 'var(--size-cat-edge)',
  borderBlockEndStyle: 'solid',
  borderBlockEndColor: 'var(--cat)',
};

interface Draft {
  id: string | null;
  name: string;
  priceMinor: string;
  categoryId: string;
  imageFilename: string | null;
}

export function ItemsScreen() {
  const userId = useActingUserId();
  const [items, setItems] = useState<ItemRecord[] | null>(null);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [dataDir, setDataDir] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [editingPrice, setEditingPrice] = useState(false);
  const [refusal, setRefusal] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const anchorRef = useRef<HTMLDivElement>(null);

  const load = async () => {
    const [itemRows, categoryRows, dir] = await Promise.all([
      listItems(true),
      listCategories(true),
      getDataDirectory(),
    ]);
    setItems(itemRows);
    setCategories(categoryRows);
    setDataDir(dir);
  };

  useEffect(() => {
    void load();
  }, []);

  const categoryName = (id: string) =>
    categories.find((c) => c.id === id)?.name ?? id;

  const save = async () => {
    if (!draft) return;
    try {
      await saveItem(
        {
          id: draft.id,
          name: draft.name.trim(),
          priceMinor: Number(draft.priceMinor || '0'),
          categoryId: draft.categoryId,
          imageFilename: draft.imageFilename,
        },
        userId,
      );
      setDraft(null);
      setRefusal(undefined);
      await load();
    } catch (error) {
      setRefusal(isPosError(error) ? error.message : 'تعذّر حفظ الصنف.');
    }
  };

  const pickImage = async (bytes: Uint8Array) => {
    if (!draft) return;
    setBusy(true);
    try {
      const filename = await storeImage(bytes, 'Item', userId);
      setDraft({ ...draft, imageFilename: filename });
      setRefusal(undefined);
    } catch (error) {
      setRefusal(isPosError(error) ? error.message : 'تعذّرت إضافة الصورة.');
    } finally {
      setBusy(false);
    }
  };

  const onKey = (key: string) => {
    if (!draft) return;
    const current = draft.priceMinor;
    const next =
      key === 'back'
        ? current.slice(0, -1)
        : key === '00'
          ? `${current}00`
          : `${current}${key}`;
    setDraft({ ...draft, priceMinor: next.replace(/^0+(?=\d)/, '') });
  };

  if (draft) {
    return (
      <div className="flex h-full flex-col overflow-y-auto" style={SCREEN} data-screen="item-form">
        <div ref={anchorRef} className="flex" style={FORM}>
          <ImageSlot
            src={resolveImage(draft.imageFilename, dataDir)}
            itemName={draft.name}
            categoryId={draft.categoryId}
            categoryName={categoryName(draft.categoryId)}
            onPick={(bytes) => void pickImage(bytes)}
            onClear={() => setDraft({ ...draft, imageFilename: null })}
            busy={busy}
          />

          <div className="flex min-w-0 flex-1 flex-col" style={{ gap: 'var(--space-5)' }}>
            <Field label="اسم الصنف" refusal={refusal}>
              <TextWell
                name="item-name"
                value={draft.name}
                onChange={(name) => setDraft({ ...draft, name })}
                focused
              />
            </Field>

            {/* FR-093b: the money keypad, and NO decimal key — one minor unit
              * is one whole pound, so there is nothing to separate. */}
            <Field label="السعر">
              <NumberWell
                name="item-price"
                value={draft.priceMinor}
                suffix="ج.س"
                focused={editingPrice}
                onSummon={() => setEditingPrice(true)}
              />
            </Field>

            <Field label="القسم">
              <div
                /*
                  * WRAPS, rather than scrolling on the inline axis.
                  *
                  * It used to be `overflow-x-auto`, which never actually
                  * scrolled: its flex parent kept the default `min-width: auto`
                  * and sized itself to the plates, so the row grew past the
                  * frame and spilled off the inline-end edge instead. Measured
                  * at 1024 the picker came out wider than the form that held it, starting well off
                  * screen. The `min-w-0` above is what would have made that
                  * container scroll.
                  *
                  * Wrapping is the better answer once it is a real choice. This
                  * is a form FIELD, and every category is an equally valid
                  * answer to it; a scroller hides some of the options behind a
                  * gesture, while a second line shows all of them. Nothing on
                  * this screen is sized from the field's height, and the form
                  * already scrolls on the block axis.
                  *
                  * At 1366 and 1920 the plates fit on one line, so this changes
                  * nothing at either binding resolution.
                  */
                className="flex flex-wrap"
                style={{ gap: 'var(--space-2)' }}
                data-region="category-picker"
              >
                {categories.map((category) => {
                  const selected = category.id === draft.categoryId;
                  return (
                    <button
                      key={category.id}
                      type="button"
                      data-category-choice={category.id}
                      aria-pressed={selected}
                      onClick={() => setDraft({ ...draft, categoryId: category.id })}
                      className="flex shrink-0 items-center justify-center"
                      style={{
                        ...categoryVars(category.id),
                        ...(selected ? { ...PLATE_TILE, ...PLATE } : PLATE_UNSELECTED),
                      }}
                    >
                      <span className="font-display text-tab whitespace-nowrap">
                        {category.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </Field>

            <div className="flex" style={{ gap: 'var(--space-3)' }}>
              <Action name="save-item" label="حفظ" onClick={() => void save()} />
              <Action
                name="cancel-item"
                label="إلغاء"
                variant="quiet"
                onClick={() => {
                  setDraft(null);
                  setRefusal(undefined);
                }}
              />
            </div>
          </div>
        </div>

        {editingPrice ? (
          <FloatingKeypad
            onKey={onKey}
            onDismiss={() => setEditingPrice(false)}
            anchorRef={anchorRef}
          />
        ) : null}
      </div>
    );
  }

  /*
   * T071 — one way to add an item, reached from two places on the same screen.
   *
   * The header action and the grid's dashed tile do the identical thing, which
   * is deliberate rather than redundant: the reference puts the tile at the head
   * of the grid where the eye already is, and keeps the header button where it
   * is on every other management screen. Sharing one handler is what keeps them
   * from drifting into two slightly different "new item" states.
   */
  const startNewItem = () =>
    setDraft({
      id: null,
      name: '',
      priceMinor: '',
      categoryId: categories[0]?.id ?? '',
      imageFilename: null,
    });

  return (
    <div className="flex h-full flex-col overflow-hidden" style={SCREEN} data-screen="items">
      <div className="flex shrink-0 items-center" style={{ padding: 'var(--space-5)' }}>
        <Action
          name="new-item"
          label="صنف جديد"
          disabled={categories.length === 0}
          onClick={startNewItem}
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {items === null ? null : items.length === 0 ? (
          <EntryEmpty
            message={
              categories.length === 0
                ? 'أضف قسمًا أولًا، ثم أضف الأصناف إليه.'
                : 'لا توجد أصناف بعد. ابدأ بإضافة صنف.'
            }
          />
        ) : (
          /*
           * The catalogue is `manage.png`'s GRID of vertical cards, not a
           * column of rows. See `DishGrid.tsx` for why this reopens T074's
           * recorded rejection, and why reopening it is not a contradiction of
           * the measurement that produced it.
           */
          <DishGrid>
            <AddNewTile
              name="add-item-tile"
              label="أضف صنفًا جديدًا"
              disabled={categories.length === 0}
              onClick={startNewItem}
            />
            {/*
              * `label` is the dish name ALONE. The row had to concatenate the
              * category onto it with an em dash to fit one line; the card gives
              * the category its own line above it, as the reference does.
              */}
            {items.map((item) => (
              <DishCard
                key={item.id}
                name={item.id}
                label={item.name}
                categoryName={categoryName(item.categoryId)}
                vars={categoryVars(item.categoryId)}
                media={
                  <CategoryMedia categoryName={categoryName(item.categoryId)} />
                }
                detail={<Amount minor={item.priceMinor} />}
                isActive={item.isActive}
                onSelect={() =>
                  setDraft({
                    id: item.id,
                    name: item.name,
                    priceMinor: String(item.priceMinor),
                    categoryId: item.categoryId,
                    imageFilename: item.imageFilename,
                  })
                }
              >
                {/* Two different facts, two different controls (FR-022,
                  * FR-025). "We ran out tonight" and "we stopped selling this"
                  * are not the same decision. */}
                {/* No `fixed`: the card's own width is the reserved track
                  * now, so a changing label cannot move anything. See the note
                  * on the action row in `DishGrid.tsx`. */}
                <Action
                  name={`available-${item.id}`}
                  label={item.isAvailable ? 'نفد اليوم' : 'متوفر'}
                  variant="quiet"
                  onClick={() => {
                    void (async () => {
                      await setItemAvailable(item.id, !item.isAvailable, userId);
                      await load();
                    })();
                  }}
                />
                <Action
                  name={`toggle-${item.id}`}
                  label={item.isActive ? 'إيقاف' : 'تفعيل'}
                  variant="quiet"
                  onClick={() => {
                    void (async () => {
                      await setItemActive(item.id, !item.isActive, userId);
                      await load();
                    })();
                  }}
                />
              </DishCard>
            ))}
          </DishGrid>
        )}
      </div>
    </div>
  );
}
