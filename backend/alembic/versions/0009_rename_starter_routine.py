"""Renomeia a rotina e o hábito iniciais em todas as contas.

Rotina "Organizar meu dia" vira "Começar o dia" e o hábito "Montar o Plano do
dia" vira "Organizar meu dia". Só mexe em quem ainda tem o nome antigo; as duas
trocas são em tabelas diferentes, então a ordem não importa.
"""

from alembic import op

revision = "0009_rename_starter_routine"
down_revision = "0008_drop_work_context"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("UPDATE routines SET name = 'Começar o dia' WHERE name = 'Organizar meu dia'")
    op.execute("UPDATE habits SET title = 'Organizar meu dia' WHERE title = 'Montar o Plano do dia'")


def downgrade() -> None:
    # Dado de produto: a pessoa pode ter renomeado de novo; desfazer não mexe.
    pass
