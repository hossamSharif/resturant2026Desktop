/*!
The one error type that crosses IPC (contracts/commands.md rule 4).

Ten kinds, serialised as `{ kind, message }` plus whatever payload the kind
carries. `kind` is what the interface branches on; `message` is Arabic and
displayable.

Two properties this module exists to guarantee:

1. **A command never returns a bare string error.** A string forces the
   frontend to match on prose, and prose changes. `kind` is the contract.
2. **`message` states what went wrong AND what to do** (FR-098). An error that
   only names the failure leaves a cashier stuck mid-sale with a customer
   waiting. The default messages below all carry the second half.

**No message here ever contains a PIN.** `Internal` is the variant a stray
`?` lands in, and the `From` impls below deliberately discard the source
detail into a generic message rather than formatting an arbitrary value that
may have travelled beside a credential (SC-008).
*/

use serde::Serialize;

/// The result type every `#[tauri::command]` in this crate returns.
pub type PosResult<T> = Result<T, PosError>;

/// The nine kinds from 002 contracts/commands.md in that document's order,
/// plus `LicenceRequired` from 004.
///
/// `#[serde(tag = "kind")]` produces exactly the wire shape the contract
/// specifies — `{ "kind": "LockedOut", "message": "…", "seconds_remaining": 60 }`
/// — without a hand-written `Serialize`.
#[derive(Debug, Clone, Serialize)]
#[serde(tag = "kind")]
pub enum PosError {
    /// The referenced row does not exist.
    NotFound { message: String },

    /// A uniqueness or state rule was broken: a second open shift, a double
    /// void. Both of those arrive here from a database constraint rather than
    /// from a prior `SELECT`, which is what closes the check-then-write window
    /// (data-model.md decisions 2 and 4).
    Conflict { message: String },

    /// The PIN was wrong, or the actor's role does not permit this command.
    ///
    /// Deliberately one kind for both. Distinguishing "no such user" from
    /// "wrong PIN" tells an attacker at an unattended till which half to keep
    /// guessing.
    Unauthorized { message: String },

    /// Per-user lockout is in force (FR-031). Carries the remaining time so
    /// the interface can say how long, which FR-098 requires and which keeps
    /// the message from reading as an accusation.
    LockedOut {
        message: String,
        seconds_remaining: i64,
    },

    /// Input failed a rule — a discount above the total, a PIN of the wrong
    /// length. The message names the rule, not the field.
    Validation { message: String },

    /// Data is in a state that should be impossible (FR-045): an order on a
    /// shift with no payment. FR-058 commits every order together with its
    /// payment and FR-045a forbids held orders, so this can only fire on a
    /// database that has been damaged. The offending orders are named.
    IntegrityFailure {
        message: String,
        order_numbers: Vec<i64>,
    },

    /// The print transport failed. **The sale is unaffected** (FR-076) — it
    /// was committed by a different command that has already returned.
    PrinterUnreachable { message: String },

    /// The backup destination is missing or unwritable. Non-fatal by
    /// construction (FR-013): a missing USB stick cannot stop the restaurant
    /// trading, so this surfaces as a dismissible warning and never throws
    /// into the launch path.
    BackupUnavailable { message: String },

    /// The machine may not sell: the free trial is spent, or the activated
    /// term has expired (004 FR-010).
    ///
    /// **A separate kind rather than a `Conflict`** (004 FR-011). The till has
    /// to tell a licence block from an ordinary refusal so it can open the
    /// licence surface instead of the generic refusal block, and the only
    /// alternative — matching on the Arabic prose — breaks the first time the
    /// copy is edited. `kind` is the contract; that is the whole point of rule
    /// 1 at the top of this file.
    ///
    /// It refuses `commit_order` and nothing else. Order history, the reports,
    /// reprints, payouts, shift close and settings all stay open (004 FR-013),
    /// because a commercial control that strands counted cash in an
    /// unreconciled drawer has created a data problem to solve a billing one.
    LicenceRequired { message: String },

    /// Anything else. Logged, never with a PIN in it.
    Internal { message: String },
}

impl PosError {
    pub fn not_found(what: impl Into<String>) -> Self {
        Self::NotFound {
            message: format!("{} غير موجود. حدّث الشاشة وحاول مرة أخرى.", what.into()),
        }
    }

    pub fn conflict(message: impl Into<String>) -> Self {
        Self::Conflict {
            message: message.into(),
        }
    }

    pub fn unauthorized() -> Self {
        Self::Unauthorized {
            message: "الرقم السري غير صحيح، أو لا تملك صلاحية هذه العملية. \
                      راجع المدير."
                .into(),
        }
    }

    pub fn locked_out(seconds_remaining: i64) -> Self {
        Self::LockedOut {
            message: format!(
                "تم إيقاف إدخال الرقم السري مؤقتًا بعد عدة محاولات. \
                 حاول بعد {seconds_remaining} ثانية، أو اطلب من مستخدم آخر تسجيل الدخول."
            ),
            seconds_remaining,
        }
    }

    pub fn validation(message: impl Into<String>) -> Self {
        Self::Validation {
            message: message.into(),
        }
    }

    pub fn integrity_failure(order_numbers: Vec<i64>) -> Self {
        let list = order_numbers
            .iter()
            .map(|n| n.to_string())
            .collect::<Vec<_>>()
            .join("، ");
        Self::IntegrityFailure {
            message: format!(
                "لا يمكن إقفال الوردية: توجد طلبات بدون عملية دفع مسجّلة ({list}). \
                 راجع هذه الطلبات قبل الإقفال."
            ),
            order_numbers,
        }
    }

    pub fn printer_unreachable(detail: impl Into<String>) -> Self {
        Self::PrinterUnreachable {
            message: format!(
                "تعذّر الوصول إلى الطابعة ({}). البيع مسجّل ولم يتأثر — \
                 يمكنك إعادة الطباعة لاحقًا.",
                detail.into()
            ),
        }
    }

    pub fn backup_unavailable(detail: impl Into<String>) -> Self {
        Self::BackupUnavailable {
            message: format!(
                "تعذّر حفظ النسخة الاحتياطية ({}). \
                 راجع مسار النسخ الاحتياطي في الإعدادات. العمل مستمر بشكل طبيعي.",
                detail.into()
            ),
        }
    }

    /// 004 FR-010, FR-011, FR-014.
    ///
    /// The message says what happened, that nothing was lost, and what to do —
    /// FR-098 in a situation where the cashier has a customer in front of them
    /// and has done nothing wrong. It deliberately does **not** carry the
    /// request code: the code belongs on the licence surface where it can be
    /// read in a large numeric face and copied, not inside a refusal string.
    pub fn licence_required(detail: impl Into<String>) -> Self {
        Self::LicenceRequired {
            message: format!(
                "{} لم يُحفظ الطلب ولم يتغيّر شيء — الأصناف كما هي. \
                 افتح شاشة التفعيل لإتمام تفعيل البرنامج.",
                detail.into()
            ),
        }
    }

    pub fn internal(context: impl Into<String>) -> Self {
        Self::Internal {
            message: format!(
                "حدث خطأ غير متوقع أثناء {}. أعد المحاولة، وإذا تكرر الخطأ راجع المدير.",
                context.into()
            ),
        }
    }

    /// The `kind` string as it crosses the wire. Used by tests to assert on the
    /// contract rather than on the Arabic prose, which is free to change.
    pub fn kind(&self) -> &'static str {
        match self {
            Self::NotFound { .. } => "NotFound",
            Self::Conflict { .. } => "Conflict",
            Self::Unauthorized { .. } => "Unauthorized",
            Self::LockedOut { .. } => "LockedOut",
            Self::Validation { .. } => "Validation",
            Self::IntegrityFailure { .. } => "IntegrityFailure",
            Self::PrinterUnreachable { .. } => "PrinterUnreachable",
            Self::BackupUnavailable { .. } => "BackupUnavailable",
            Self::LicenceRequired { .. } => "LicenceRequired",
            Self::Internal { .. } => "Internal",
        }
    }
}

impl std::fmt::Display for PosError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        let message = match self {
            Self::NotFound { message }
            | Self::Conflict { message }
            | Self::Unauthorized { message }
            | Self::LockedOut { message, .. }
            | Self::Validation { message }
            | Self::IntegrityFailure { message, .. }
            | Self::PrinterUnreachable { message }
            | Self::BackupUnavailable { message }
            | Self::LicenceRequired { message }
            | Self::Internal { message } => message,
        };
        write!(f, "{}: {message}", self.kind())
    }
}

impl std::error::Error for PosError {}

/*
 * A rusqlite error reaching a `?` becomes an error the interface can act on.
 *
 * The one mapping that carries weight: a UNIQUE violation becomes `Conflict`,
 * not `Internal`. Two rules in this schema are enforced by a unique index
 * rather than by an application check, precisely so there is no window between
 * reading and writing —
 *
 *   - `one_open_shift`            (FR-039, data-model.md decision 4)
 *   - `voids.UNIQUE(order_id)`    (FR-066, data-model.md decision 3)
 *
 * — and both are supposed to surface to the cashier as a plain refusal. Losing
 * them into `Internal` would turn "a shift is already open" into "something
 * went wrong", which is the failure FR-098 names.
 */
impl From<rusqlite::Error> for PosError {
    fn from(err: rusqlite::Error) -> Self {
        use rusqlite::ErrorCode;

        match &err {
            rusqlite::Error::QueryReturnedNoRows => {
                PosError::not_found("السجل المطلوب")
            }
            rusqlite::Error::SqliteFailure(sqlite_error, _) => {
                match sqlite_error.code {
                    ErrorCode::ConstraintViolation => PosError::conflict(
                        "لا يمكن تنفيذ العملية: تتعارض مع قاعدة في قاعدة البيانات. \
                         حدّث الشاشة وراجع الحالة الحالية."
                            .to_string(),
                    ),
                    _ => PosError::internal("الوصول إلى قاعدة البيانات"),
                }
            }
            _ => PosError::internal("الوصول إلى قاعدة البيانات"),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn serialises_as_kind_and_message() {
        let json = serde_json::to_value(PosError::unauthorized()).unwrap();
        assert_eq!(json["kind"], "Unauthorized");
        assert!(json["message"].as_str().unwrap().contains('ا'));
    }

    #[test]
    fn locked_out_carries_seconds_remaining() {
        let json = serde_json::to_value(PosError::locked_out(60)).unwrap();
        assert_eq!(json["kind"], "LockedOut");
        assert_eq!(json["seconds_remaining"], 60);
        // FR-098: the message must say how long, not merely that it is locked.
        assert!(json["message"].as_str().unwrap().contains("60"));
    }

    #[test]
    fn integrity_failure_names_the_offending_orders() {
        let json = serde_json::to_value(PosError::integrity_failure(vec![7, 12])).unwrap();
        assert_eq!(json["kind"], "IntegrityFailure");
        assert_eq!(json["order_numbers"], serde_json::json!([7, 12]));
        assert!(json["message"].as_str().unwrap().contains('7'));
    }

    #[test]
    fn every_kind_round_trips_its_name() {
        // If a kind is added without extending `kind()`, this fails to compile
        // rather than silently reporting the wrong string.
        for error in [
            PosError::not_found("عنصر"),
            PosError::conflict("x".to_string()),
            PosError::unauthorized(),
            PosError::locked_out(1),
            PosError::validation("x".to_string()),
            PosError::integrity_failure(vec![1]),
            PosError::printer_unreachable("x"),
            PosError::backup_unavailable("x"),
            PosError::licence_required("انتهت النسخة التجريبية."),
            PosError::internal("x"),
        ] {
            let json = serde_json::to_value(&error).unwrap();
            assert_eq!(json["kind"], error.kind());
        }
    }

    #[test]
    fn a_unique_violation_becomes_conflict_not_internal() {
        // FR-039 and FR-066 are both enforced by a unique index. If this
        // mapping is lost, "a shift is already open" reads as "something went
        // wrong" and the cashier has nothing to act on (FR-098).
        let err = rusqlite::Error::SqliteFailure(
            rusqlite::ffi::Error {
                code: rusqlite::ErrorCode::ConstraintViolation,
                extended_code: 2067, // SQLITE_CONSTRAINT_UNIQUE
            },
            None,
        );
        assert_eq!(PosError::from(err).kind(), "Conflict");
    }
}
