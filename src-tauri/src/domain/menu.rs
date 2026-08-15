/*!
The menu: categories and items (FR-014, FR-016 … FR-022, FR-025).

**Story 1 implements the two read-only commands** — `list_categories` and
`list_items` — though `contracts/commands.md` files them under Story 2. US1
acceptance scenario 8 and FR-014 require the till to render *database records*
rather than fixtures, and that needs the reads. Every **write** command
(`save_*`, `set_*_active`, `reorder_*`) stays in Story 2, T072–T077.

There is no `delete_category` and no `delete_item`, in this module or in the
contract. FR-025 and SC-006 make removal `set_*_active(false)`, and **the
absence of the verb from the surface is the enforcement**.
*/

use rusqlite::{Connection, Row};
use serde::{Deserialize, Serialize};
use tauri::State;

use crate::db::Db;
use crate::domain::new_id;
use crate::error::{PosError, PosResult};

/// A stored category row.
///
/// **No colour field**, deliberately (data-model.md). The ramp is keyed by
/// category id in `src/styles/theme.css` and resolved through
/// `src/lib/categoryStyle.ts`; a colour here would be a second source of truth
/// for something the token layer owns, and a direct FR-094 violation.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Category {
    pub id: String,
    pub name: String,
    pub display_order: i64,
    pub is_active: bool,
}

impl Category {
    pub const COLUMNS: &'static str = "id, name, display_order, is_active";

    pub fn from_row(row: &Row<'_>) -> rusqlite::Result<Self> {
        Ok(Self {
            id: row.get(0)?,
            name: row.get(1)?,
            display_order: row.get(2)?,
            is_active: row.get::<_, i64>(3)? != 0,
        })
    }
}

/// A stored item row.
///
/// `image_filename` is a **filename**, never bytes and never a URL (Principle
/// XII, SC-005) — it resolves against the data directory. `None` is a
/// first-class designed state covering roughly a third of the menu, rendered as
/// the category-coloured plate (FR-021).
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Item {
    pub id: String,
    pub name: String,
    /// Integer minor units. **One minor unit is one whole pound** (FR-093a).
    pub price_minor: i64,
    pub category_id: String,
    pub image_filename: Option<String>,
    /// Sold out today (FR-022) — dimmed and not tappable on the till.
    pub is_available: bool,
    /// On the menu at all (FR-025) — removal is deactivation, never deletion.
    pub is_active: bool,
}

impl Item {
    pub const COLUMNS: &'static str =
        "id, name, price_minor, category_id, image_filename, is_available, is_active";

    pub fn from_row(row: &Row<'_>) -> rusqlite::Result<Self> {
        Ok(Self {
            id: row.get(0)?,
            name: row.get(1)?,
            price_minor: row.get(2)?,
            category_id: row.get(3)?,
            image_filename: row.get(4)?,
            is_available: row.get::<_, i64>(5)? != 0,
            is_active: row.get::<_, i64>(6)? != 0,
        })
    }
}

/// FR-014, FR-016, FR-017.
///
/// Ordered by `display_order`, which is an explicit column rather than
/// insertion order — FR-017 lets an administrator arrange the band, and the
/// till's category order is the thing the cashier's muscle memory is built on.
pub fn list_categories_in(
    connection: &Connection,
    include_inactive: bool,
) -> PosResult<Vec<Category>> {
    let sql = format!(
        "SELECT {} FROM categories {} ORDER BY display_order, name",
        Category::COLUMNS,
        if include_inactive { "" } else { "WHERE is_active = 1" },
    );
    let mut statement = connection.prepare(&sql)?;
    let rows = statement.query_map([], Category::from_row)?;
    Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
}

/// FR-014, FR-018.
///
/// **`is_available = 0` items are still returned.** Unavailable is not hidden:
/// FR-022 requires the card to be visibly dimmed and not tappable, because a
/// cashier who cannot see the item at all keeps looking for it. Only
/// `is_active = 0` removes an item from the till.
///
/// **An item in a deactivated category is also excluded.** Deactivating a
/// category takes its items off the till with it — otherwise those items would
/// be returned with a `category_id` whose tab no longer exists, and the grid
/// would hold cards the band cannot reach. The items themselves are untouched
/// (FR-025), so reactivating the category brings them all back.
pub fn list_items_in(
    connection: &Connection,
    include_inactive: bool,
) -> PosResult<Vec<Item>> {
    let columns = Item::COLUMNS
        .split(", ")
        .map(|c| format!("i.{c}"))
        .collect::<Vec<_>>()
        .join(", ");

    let sql = if include_inactive {
        format!("SELECT {columns} FROM items i ORDER BY i.name")
    } else {
        format!(
            "SELECT {columns} FROM items i
             JOIN categories c ON c.id = i.category_id
             WHERE i.is_active = 1 AND c.is_active = 1
             ORDER BY i.name"
        )
    };

    let mut statement = connection.prepare(&sql)?;
    let rows = statement.query_map([], Item::from_row)?;
    Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
}

/* ===========================================================================
 * Writes (Story 2 — T072 … T077)
 *
 * `save_*` are upserts: a `None` id inserts, a `Some(id)` updates. There is no
 * `delete_*` in this module or in the contract — FR-025 and SC-006 make removal
 * `set_*_active(false)`, and **the absence of the verb from the surface is the
 * enforcement**.
 * ======================================================================== */

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CategoryInput {
    pub id: Option<String>,
    pub name: String,
    pub display_order: i64,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ItemInput {
    pub id: Option<String>,
    pub name: String,
    pub price_minor: i64,
    pub category_id: String,
    pub image_filename: Option<String>,
}

fn require_name(name: &str, what: &str) -> PosResult<String> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err(PosError::validation(format!("اكتب {what}.")));
    }
    Ok(trimmed.to_string())
}

fn fetch_category(connection: &Connection, id: &str) -> PosResult<Category> {
    let sql = format!("SELECT {} FROM categories WHERE id = ?1", Category::COLUMNS);
    connection
        .query_row(&sql, [id], Category::from_row)
        .map_err(|_| PosError::not_found("القسم"))
}

fn fetch_item(connection: &Connection, id: &str) -> PosResult<Item> {
    let sql = format!("SELECT {} FROM items WHERE id = ?1", Item::COLUMNS);
    connection
        .query_row(&sql, [id], Item::from_row)
        .map_err(|_| PosError::not_found("الصنف"))
}

/// FR-016.
pub fn save_category_in(
    connection: &Connection,
    input: &CategoryInput,
) -> PosResult<Category> {
    let name = require_name(&input.name, "اسم القسم")?;

    let id = match &input.id {
        Some(id) => {
            connection.execute(
                "UPDATE categories SET name = ?1, display_order = ?2 WHERE id = ?3",
                rusqlite::params![name, input.display_order, id],
            )?;
            id.clone()
        }
        None => {
            /*
             * A slug id, not a uuid, and this is the one place in the schema
             * where that matters: the category ramp in theme.css is keyed by
             * `--color-cat-<id>`, so a category created with the id `grills`
             * picks up the grills plate. An administrator recreating one of the
             * eight seeded categories therefore gets its colour back, and
             * anything else gets the designed neutral fallback (T027).
             */
            let slug = slug_from(&name);
            let taken: bool = connection.query_row(
                "SELECT EXISTS (SELECT 1 FROM categories WHERE id = ?1)",
                [&slug],
                |row| row.get(0),
            )?;
            let id = if taken { new_id() } else { slug };

            connection.execute(
                "INSERT INTO categories (id, name, display_order) VALUES (?1, ?2, ?3)",
                rusqlite::params![id, name, input.display_order],
            )?;
            id
        }
    };

    fetch_category(connection, &id)
}

/// A lowercase ASCII slug, or an empty string for a name with no ASCII in it.
///
/// Arabic category names produce nothing here, which is correct: only the eight
/// seeded ids are ramped, and those are ASCII. An empty slug falls through to a
/// uuid.
fn slug_from(name: &str) -> String {
    let slug: String = name
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == ' ')
        .collect::<String>()
        .trim()
        .to_ascii_lowercase()
        .replace(' ', "-");
    slug
}

/// FR-017 — rewrite `display_order` across the whole set in ONE transaction.
///
/// All-or-nothing deliberately: a partially applied reorder leaves the band in
/// an order nobody chose, and the cashier's muscle memory is built on that
/// order (design-plan-002.md §A.1.3).
pub fn reorder_categories_in(
    connection: &mut Connection,
    ordered_ids: &[String],
) -> PosResult<()> {
    let tx = connection.transaction()?;
    for (index, id) in ordered_ids.iter().enumerate() {
        let changed = tx.execute(
            "UPDATE categories SET display_order = ?1 WHERE id = ?2",
            rusqlite::params![index as i64 + 1, id],
        )?;
        if changed == 0 {
            return Err(PosError::not_found("القسم"));
        }
    }
    tx.commit()?;
    Ok(())
}

/// FR-025 — deactivation, never deletion.
pub fn set_category_active_in(
    connection: &Connection,
    id: &str,
    active: bool,
) -> PosResult<Category> {
    let changed = connection.execute(
        "UPDATE categories SET is_active = ?1 WHERE id = ?2",
        rusqlite::params![i64::from(active), id],
    )?;
    if changed == 0 {
        return Err(PosError::not_found("القسم"));
    }
    fetch_category(connection, id)
}

/// FR-018, FR-019.
pub fn save_item_in(connection: &Connection, input: &ItemInput) -> PosResult<Item> {
    let name = require_name(&input.name, "اسم الصنف")?;

    // FR-093a: the stored integer IS the pound. A price is a whole number of
    // pounds and cannot be negative; the schema CHECK repeats this, but the
    // command owns the message.
    if input.price_minor < 0 {
        return Err(PosError::validation(
            "السعر لا يمكن أن يكون أقل من صفر.".to_string(),
        ));
    }

    let category_exists: bool = connection.query_row(
        "SELECT EXISTS (SELECT 1 FROM categories WHERE id = ?1)",
        [&input.category_id],
        |row| row.get(0),
    )?;
    if !category_exists {
        return Err(PosError::validation("اختر قسمًا للصنف.".to_string()));
    }

    let id = match &input.id {
        Some(id) => {
            let changed = connection.execute(
                "UPDATE items
                 SET name = ?1, price_minor = ?2, category_id = ?3, image_filename = ?4
                 WHERE id = ?5",
                rusqlite::params![
                    name,
                    input.price_minor,
                    input.category_id,
                    input.image_filename,
                    id
                ],
            )?;
            if changed == 0 {
                return Err(PosError::not_found("الصنف"));
            }
            id.clone()
        }
        None => {
            let id = new_id();
            connection.execute(
                "INSERT INTO items (id, name, price_minor, category_id, image_filename)
                 VALUES (?1, ?2, ?3, ?4, ?5)",
                rusqlite::params![
                    id,
                    name,
                    input.price_minor,
                    input.category_id,
                    input.image_filename
                ],
            )?;
            id
        }
    };

    fetch_item(connection, &id)
}

/// FR-025 — off the menu entirely.
pub fn set_item_active_in(
    connection: &Connection,
    id: &str,
    active: bool,
) -> PosResult<Item> {
    let changed = connection.execute(
        "UPDATE items SET is_active = ?1 WHERE id = ?2",
        rusqlite::params![i64::from(active), id],
    )?;
    if changed == 0 {
        return Err(PosError::not_found("الصنف"));
    }
    fetch_item(connection, id)
}

/// FR-022 — sold out today. Still on the till, dimmed and untappable.
pub fn set_item_available_in(
    connection: &Connection,
    id: &str,
    available: bool,
) -> PosResult<Item> {
    let changed = connection.execute(
        "UPDATE items SET is_available = ?1 WHERE id = ?2",
        rusqlite::params![i64::from(available), id],
    )?;
    if changed == 0 {
        return Err(PosError::not_found("الصنف"));
    }
    fetch_item(connection, id)
}

/* ===========================================================================
 * Commands
 * ======================================================================== */

#[tauri::command]
pub fn list_categories(
    db: State<'_, Db>,
    include_inactive: bool,
) -> PosResult<Vec<Category>> {
    db.with(|c| list_categories_in(c, include_inactive))
}

#[tauri::command]
pub fn list_items(db: State<'_, Db>, include_inactive: bool) -> PosResult<Vec<Item>> {
    db.with(|c| list_items_in(c, include_inactive))
}

/*
 * Every write below takes the acting `user_id` (FR-037, SC-010). The
 * administrator-only role check is applied by the guard in T101 (Story 3),
 * written once and applied across every administrative command at the same
 * time — a check bolted onto each command here would be six implementations of
 * one rule.
 */

#[tauri::command]
pub fn save_category(
    db: State<'_, Db>,
    category: CategoryInput,
    user_id: String,
) -> PosResult<Category> {
    crate::domain::require_admin(&db, &user_id)?;
    db.with(|c| save_category_in(c, &category))
}

#[tauri::command]
pub fn reorder_categories(
    db: State<'_, Db>,
    ordered_ids: Vec<String>,
    user_id: String,
) -> PosResult<()> {
    crate::domain::require_admin(&db, &user_id)?;
    db.with_mut(|c| reorder_categories_in(c, &ordered_ids))
}

#[tauri::command]
pub fn set_category_active(
    db: State<'_, Db>,
    id: String,
    active: bool,
    user_id: String,
) -> PosResult<Category> {
    crate::domain::require_admin(&db, &user_id)?;
    db.with(|c| set_category_active_in(c, &id, active))
}

#[tauri::command]
pub fn save_item(db: State<'_, Db>, item: ItemInput, user_id: String) -> PosResult<Item> {
    crate::domain::require_admin(&db, &user_id)?;
    db.with(|c| save_item_in(c, &item))
}

#[tauri::command]
pub fn set_item_active(
    db: State<'_, Db>,
    id: String,
    active: bool,
    user_id: String,
) -> PosResult<Item> {
    crate::domain::require_admin(&db, &user_id)?;
    db.with(|c| set_item_active_in(c, &id, active))
}

/// FR-022. **Not administrator-only**: marking something sold out is a
/// service-floor action a cashier performs mid-shift, and requiring a manager
/// for it would mean the till shows food the kitchen has run out of.
#[tauri::command]
pub fn set_item_available(
    db: State<'_, Db>,
    id: String,
    available: bool,
    user_id: String,
) -> PosResult<Item> {
    let _ = user_id;
    db.with(|c| set_item_available_in(c, &id, available))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn seeded() -> Db {
        let db = Db::open_in_memory().unwrap();
        db.with_mut(crate::db::migrations::run).unwrap();
        db.with(|c| {
            c.execute_batch(
                "INSERT INTO categories (id, name, display_order, is_active) VALUES
                   ('grills',     'مشويات',        2, 1),
                   ('cold-drinks','مشروبات باردة', 1, 1),
                   ('desserts',   'حلويات',        3, 0);
                 INSERT INTO items
                   (id, name, price_minor, category_id, image_filename,
                    is_available, is_active) VALUES
                   ('tikka',  'تكة لحم',    3200, 'grills',      'tikka.webp', 1, 1),
                   ('kabab',  'كباب حلة',   4500, 'grills',      NULL,         0, 1),
                   ('basbusa','بسبوسة',      900, 'desserts',    NULL,         1, 0);",
            )?;
            Ok(())
        })
        .unwrap();
        db
    }

    #[test]
    fn categories_come_back_in_display_order_not_insertion_order() {
        // FR-017. The band's order is what the cashier's muscle memory is on.
        let db = seeded();
        let ids: Vec<String> = db
            .with(|c| list_categories_in(c, true))
            .unwrap()
            .into_iter()
            .map(|c| c.id)
            .collect();
        assert_eq!(ids, ["cold-drinks", "grills", "desserts"]);
    }

    #[test]
    fn an_inactive_category_is_excluded_by_default_and_included_on_request() {
        // The till gets active only; the administrative list gets everything,
        // because FR-025 means deactivated rows exist forever and the admin
        // screen is where they are managed.
        let db = seeded();

        let till: Vec<String> = db
            .with(|c| list_categories_in(c, false))
            .unwrap()
            .into_iter()
            .map(|c| c.id)
            .collect();
        assert_eq!(till, ["cold-drinks", "grills"]);

        assert_eq!(db.with(|c| list_categories_in(c, true)).unwrap().len(), 3);
    }

    #[test]
    fn an_unavailable_item_is_still_returned_to_the_till() {
        // FR-022 — dimmed and untappable, NOT hidden. A cashier who cannot see
        // the item at all keeps looking for it.
        let db = seeded();
        let items = db.with(|c| list_items_in(c, false)).unwrap();

        let kabab = items.iter().find(|i| i.id == "kabab").unwrap();
        assert!(!kabab.is_available);
        assert!(kabab.is_active);
    }

    #[test]
    fn an_inactive_item_leaves_the_till() {
        // FR-025. Two flags, two meanings: "sold out tonight" and "no longer on
        // the menu" are different facts and only the second removes the card.
        let db = seeded();
        let ids: Vec<String> = db
            .with(|c| list_items_in(c, false))
            .unwrap()
            .into_iter()
            .map(|i| i.id)
            .collect();
        assert!(!ids.contains(&"basbusa".to_string()));
        assert_eq!(db.with(|c| list_items_in(c, true)).unwrap().len(), 3);
    }

    #[test]
    fn an_item_with_no_image_carries_none_rather_than_an_empty_string() {
        // The till branches on this to render the designed plate (FR-021). An
        // empty string would take the with-image path and render a broken img.
        let db = seeded();
        let items = db.with(|c| list_items_in(c, true)).unwrap();
        assert_eq!(
            items.iter().find(|i| i.id == "kabab").unwrap().image_filename,
            None
        );
        assert_eq!(
            items.iter().find(|i| i.id == "tikka").unwrap().image_filename,
            Some("tikka.webp".to_string())
        );
    }

    #[test]
    fn an_item_carries_a_filename_never_a_path_or_bytes() {
        // Principle XII, SC-005. The row holds a filename that resolves against
        // the data directory; zero image bytes reach the database.
        let db = seeded();
        let items = db.with(|c| list_items_in(c, true)).unwrap();
        for item in items {
            if let Some(name) = item.image_filename {
                assert!(!name.contains('/'), "a path reached image_filename: {name}");
                assert!(!name.contains('\\'), "a path reached image_filename: {name}");
            }
        }
    }

    #[test]
    fn prices_serialise_as_whole_pounds_in_a_json_number() {
        // FR-093a and contracts/commands.md rule 3: money crosses as i64 minor
        // units, serialised as a JSON number, and one minor unit is one pound.
        let db = seeded();
        let items = db.with(|c| list_items_in(c, true)).unwrap();
        let tikka = items.iter().find(|i| i.id == "tikka").unwrap();

        let json = serde_json::to_value(tikka).unwrap();
        assert_eq!(json["priceMinor"], 3_200);
        assert!(json["priceMinor"].is_number());
        assert!(json["imageFilename"].is_string());
    }

    #[test]
    fn an_empty_menu_is_an_empty_list_not_an_error() {
        // The state a machine is in the moment the first-run wizard finishes:
        // an administrator exists, and there is no menu yet (US1 independent
        // test). The till has to render that.
        let db = Db::open_in_memory().unwrap();
        db.with_mut(crate::db::migrations::run).unwrap();

        assert!(db.with(|c| list_categories_in(c, false)).unwrap().is_empty());
        assert!(db.with(|c| list_items_in(c, false)).unwrap().is_empty());
    }
}
