"""Remove o contexto da tarefa (pessoal / trabalho interno / cliente).

O campo nunca foi usado em nenhuma regra nem tela além do próprio seletor e
confundia com a categoria. A coluna e o tipo saem do banco.
"""

from alembic import op

revision = "0008_drop_work_context"
down_revision = "0007_starter_routine"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("ALTER TABLE tasks DROP COLUMN IF EXISTS work_context")
    op.execute("DROP TYPE IF EXISTS work_context")


def downgrade() -> None:
    op.execute("CREATE TYPE work_context AS ENUM ('personal', 'internal_work', 'client_work')")
    op.execute(
        "ALTER TABLE tasks ADD COLUMN work_context work_context NOT NULL DEFAULT 'personal'"
    )
