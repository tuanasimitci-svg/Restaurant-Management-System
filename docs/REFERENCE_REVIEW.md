# Reference Review and Design Application

## Instructor document

Source: `C:/Users/w-11/OneDrive/Masaüstü/Restaurant_Management_System/Projects.docx`.

Read all main-body paragraphs and the checklist table; no additional nonempty header/footer text was found. The restaurant assignment is topic 8. Applicable content is the general requirements, topic 8, and the student minimum SQL/submission checklist. Other topics are context, not extra assigned scope.

The general deliverables cover title, problem, requirements, ER/EER, relational schema, keys, constraints, minimum 3NF, CREATE TABLE, sample data, queries/complex queries, DML, views/triggers, interface, tests/results, screenshots, technical report, presentation, source, and SQL script. Topic 8 adds reservation/ordering systems, order-total trigger, and sales reporting. The exact SQL minima are preserved in PROJECT_REQUIREMENTS.md.

No deadline, team size, query parameter values, dataset row minimum, marking rubric, restaurant address, tax policy, or interface layout is specified for the restaurant topic. These are not inferred from unrelated topics.

## Book identity and review scope

Source: `C:/Users/w-11/OneDrive/Masaüstü/Restaurant_Management_System/Fundamentals of Database Systems .pdf ( PDFDrive ).pdf`.

The supplied file has 1,273 PDF pages. Title and copyright pages identify **Fundamentals of Database Systems, Seventh Edition**, Ramez Elmasri and Shamkant B. Navathe, ISBN 978-0-13-397077-7, copyright 2016. Text extraction was readable on the relevant pages. Contents entries establish the requested chapter subjects; selected relevant explanatory sections were read directly. This review does not claim exhaustive reading of all chapters/pages.

Printed Arabic page numbers in the main body have a +31 PDF-page offset in this supplied copy (e.g., printed page 299 is PDF page 330). The following section references use the book's printed numbering and identify the design concepts reviewed, rather than reproducing the textbook.

| Chapter | Reviewed concepts and locations | Project application |
|---|---|---|
| 3 | Conceptual design, section 3.1 (pp. 60-62); scalar/multivalued/derived attributes, 3.3 (pp. 63-71); cardinality/participation, 3.4.3 (pp. 76-78); relationship attributes, 3.4.4 (p. 78); naming/design choices, 3.7 (pp. 81-85) | Named entities, exact optional/mandatory participation, weak owner-dependent lines, derived order totals, Crow's Foot draft with explicit semantics |
| 4 | Super/subclasses and inheritance, 4.1 (pp. 108-110); predicate/discriminator specialization, disjointness and totalness, 4.3.1 (pp. 113-115) | Total/disjoint Order specialization, with DINE_IN table participation and TAKEAWAY absence of table |
| 5 | Domain/key/null/entity/referential integrity, 5.2 (pp. 157-164); distinction between schema and semantic constraints (p. 158) | Typed IDs, candidate keys, FKs, NULL rationale, explicit business-rule enforcement matrix |
| 6 | SQL DDL/types and attribute/tuple constraints, 6.1-6.2 (pp. 179-186); query/DML coverage, 6.3-6.4 (pp. 187-200) | MySQL DDL, NOT NULL/UNIQUE/CHECK, DECIMAL money, future labelled SELECT/INSERT/UPDATE/DELETE demonstrations |
| 7 | Nested/complex retrieval and aggregation, 7.1 (pp. 207-225); assertions/triggers, 7.2 (pp. 225-227); views, 7.3 (pp. 228-232) | Planned JOIN/subquery/GROUP BY/HAVING examples, event coverage for totals, balance and reporting views; adapt textbook dialect examples to MySQL |
| 9 | Regular/weak entity and relationship mapping, 9.1.1 (pp. 290-297); specialization mapping options, 9.2.1 (pp. 298-301), particularly option 8C (p. 299) | PK + partial key for Order_Items, N-side FKs, optional 1:1 association relation, single Orders table with discriminator |
| 14 | Redundancy/update anomalies, 14.1 (pp. 461-470); FDs, 14.2 (pp. 471-474); 1NF/2NF/3NF, 14.3 (pp. 474-483); all-candidate-key definitions, 14.4 (pp. 483-487); BCNF, 14.5 (pp. 487-491) | Explicit FD inventory, no copied customer/menu/employee facts in transaction rows, historical-price semantics, omitted persisted line_total, normalization example |
| 15 | FD closure/minimal cover, 15.1 (pp. 505-513); dependency preservation/losslessness, 15.2 (pp. 513-518); 3NF synthesis, 15.3.1 (pp. 519-522); null/dangling tuple concerns, 15.4 (pp. 523-526) | Key closure/minimal-cover example, lossless binary splits and dependency preservation, LEFT JOIN for optional entities, separate aggregation of independent child collections |

The chapter-wide ranges locate topics; the targeted reading focused on sections relevant to this design. Advanced dependencies such as MVD/4NF/5NF are background rather than assigned additional normalization targets. Chapter 15's requirement to evaluate decompositions as a whole informs the lossless/dependency-preserving example, not a blanket proof about every arbitrary application join.

## MySQL-specific verification sources

The book presents general relational/SQL concepts and includes dialect-specific trigger examples. Product syntax must follow MySQL 8 rather than copying those examples literally. Official documentation consulted on 2026-10-10:

- [MySQL 8 CHECK constraints](https://dev.mysql.com/doc/refman/8.0/en/create-table-check-constraints.html): enforce CHECK from 8.0.16; row checks cannot query other tables. This establishes the minimum server version and why overlap/capacity/payment contracts are separate.
- [MySQL 8 foreign keys](https://dev.mysql.com/doc/refman/8.0/en/create-table-foreign-keys.html): cascaded FK actions do not activate triggers; use RESTRICT and explicit item DML to preserve event coverage.
- [MySQL 8 trigger syntax and examples](https://dev.mysql.com/doc/refman/8.0/en/trigger-syntax.html): separate row-event triggers, OLD/NEW values, compound bodies and delimiter handling.
- [MySQL 8.0 server DDL implementation](https://github.com/mysql/mysql-server/blob/8.0/sql/sql_table.cc): the CHECK/FK referential-action compatibility guard excludes RESTRICT from the prohibited value-changing actions. This supports the conditional Orders.table_id CHECK with RESTRICT; it does not replace runtime verification.

These sources supplement implementation syntax; they do not replace the supplied instructor document or book.
