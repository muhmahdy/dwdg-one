/* Goals and KPIs of managers and members: progress bars, and for those allowed, adding, updating and removing. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type SyntheticEvent } from 'react';
import { divisionOf } from '@/app/config/org';
import { Button, IconButton } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { inputClass, invalidClass } from '@/components/ui/forms';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import { dShort } from '@/lib/time';
import { showToast } from '@/lib/workspace/transaction';
import type { DivisionId, Person } from '@/types/workspace';
import { addGoal, canSetGoalsFor, listGoals, removeGoal, setGoalProgress, type Goal } from '../services/goals';
import { kpiSuggestions } from '../services/kpi-suggestions';
import { Nothing, Panel } from './Panel';

const KEY = ['dashboard-goals'];
const failed = () => {
  showToast(t('Could not save. Please try again.'));
};

function GoalRow({ g, name, edit, refresh }: { g: Goal; name: string; edit: boolean; refresh: () => void }) {
  const [value, setValue] = useState(String(g.current));
  const [confirming, setConfirming] = useState(false);
  const progress = useMutation({
    mutationFn: (n: number) => setGoalProgress(g.id, n),
    onSuccess: refresh,
    onError: failed,
  });
  const remove = useMutation({ mutationFn: () => removeGoal(g.id), onSuccess: refresh, onError: failed });
  const share = Math.min(100, Math.round((g.current / g.target) * 100));
  const commit = () => {
    const n = Number(value);
    if (value.trim() && Number.isFinite(n) && n >= 0 && n !== g.current) progress.mutate(n);
    else setValue(String(g.current));
  };
  return (
    <div className="grid gap-1 border-t border-line py-2 first:border-0">
      <div className="flex items-start gap-2">
        <div className="mr-auto min-w-0">
          <b className="block text-d13 font-[550]">{g.title}</b>
          <small className="text-d12 text-mute">
            {g.kind === 'kpi' ? 'KPI' : t('Goal')} · {name}
            {g.due ? ` · ${dShort(g.due)}` : ''}
          </small>
        </div>
        <span className="text-d12 whitespace-nowrap text-mute type-num">
          {g.current} / {g.target} {g.unit}
        </span>
        {edit &&
          (confirming ? (
            <Button
              small
              variant="danger"
              onClick={() => {
                remove.mutate();
              }}
            >
              {t('Delete')}
            </Button>
          ) : (
            <IconButton
              className="size-6"
              aria-label={t('Remove {who}', { who: g.title })}
              onClick={() => {
                setConfirming(true);
              }}
            >
              <Icon name="close" size="xs" />
            </IconButton>
          ))}
      </div>
      <div className="flex items-center gap-2">
        <div
          className="h-2 flex-1 overflow-hidden rounded-full bg-fill"
          role="progressbar"
          aria-label={g.title}
          aria-valuenow={share}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <i className="block h-full rounded-full bg-green" style={{ width: `${share}%` }} />
        </div>
        <span className="w-9 text-right text-d12 type-num">{share}%</span>
        {edit && (
          <input
            className={cn(inputClass, 'h-7 w-20 text-d12')}
            type="number"
            min={0}
            aria-label={t('Current value of {x}', { x: g.title })}
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
            }}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
          />
        )}
      </div>
    </div>
  );
}

function GoalForm({ people, done }: { people: Person[]; done: () => void }) {
  const [person, setPerson] = useState('');
  const [kind, setKind] = useState<Goal['kind']>('kpi');
  const [title, setTitle] = useState('');
  const [target, setTarget] = useState('100');
  const [unit, setUnit] = useState('%');
  const [due, setDue] = useState('');
  const [tried, setTried] = useState(false);
  const add = useMutation({ mutationFn: addGoal, onSuccess: done, onError: failed });
  const n = Number(target);
  const division = people.find((p) => p.id === person)?.div;
  const bad = { person: !person, title: !title.trim(), target: !(n > 0) };
  const submit = (e: SyntheticEvent) => {
    e.preventDefault();
    setTried(true);
    if (bad.person || bad.title || bad.target) return;
    add.mutate({ person, kind, title: title.trim(), target: n, unit: unit.trim(), due: due || null });
  };
  const field = (invalid: boolean) => cn(inputClass, 'w-full min-w-0', tried && invalid && invalidClass);
  return (
    <form className="mb-2 grid grid-cols-2 gap-2 rounded-[10px] bg-surface-2 p-2.5" onSubmit={submit}>
      <select
        className={field(bad.person)}
        aria-label={t('Who')}
        value={person}
        onChange={(e) => {
          setPerson(e.target.value);
        }}
      >
        <option value="">{t('Choose a person')}</option>
        {people.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
      <select
        className={field(false)}
        aria-label={t('Type')}
        value={kind}
        onChange={(e) => {
          setKind(e.target.value as Goal['kind']);
        }}
      >
        <option value="kpi">KPI</option>
        <option value="goal">{t('Goal')}</option>
      </select>
      {kind === 'kpi' && (
        <div className="col-span-2">
          {division ? (
            <>
              <small className="mb-1 block text-d12 text-mute">
                {t('Suggested KPIs for {div}', { div: divisionOf(division)?.short ?? division })}
              </small>
              <div className="flex flex-wrap gap-1.5">
                {kpiSuggestions(division).map((k) => (
                  <Button
                    key={k.title}
                    small
                    aria-pressed={title === k.title}
                    onClick={() => {
                      setTitle(k.title);
                      setUnit(k.unit);
                      setTarget(k.unit === '%' ? '100' : '');
                    }}
                  >
                    {k.title}
                  </Button>
                ))}
              </div>
            </>
          ) : (
            !person && (
              <small className="block text-d12 text-mute">
                {t('Choose a person to see KPI suggestions for their division.')}
              </small>
            )
          )}
        </div>
      )}
      <input
        className={cn(field(bad.title), 'col-span-2')}
        aria-label={t('Title')}
        placeholder={t('What should be reached?')}
        value={title}
        maxLength={200}
        onChange={(e) => {
          setTitle(e.target.value);
        }}
      />
      <input
        className={field(bad.target)}
        type="number"
        aria-label={t('Target')}
        placeholder={t('Target')}
        value={target}
        onChange={(e) => {
          setTarget(e.target.value);
        }}
      />
      <input
        className={field(false)}
        aria-label={t('Unit')}
        placeholder={t('Unit')}
        value={unit}
        maxLength={20}
        onChange={(e) => {
          setUnit(e.target.value);
        }}
      />
      <input
        className={field(false)}
        type="date"
        aria-label={t('Due')}
        value={due}
        onChange={(e) => {
          setDue(e.target.value);
        }}
      />
      <Button type="submit" variant="primary" disabled={add.isPending}>
        {t('Save')}
      </Button>
    </form>
  );
}

export function GoalsPanel({
  me,
  people,
  div,
  className,
}: {
  me: Person;
  people: Person[];
  div: DivisionId | 'all';
  className?: string;
}) {
  const [adding, setAdding] = useState(false);
  const client = useQueryClient();
  const goals = useQuery({ queryKey: [...KEY, me.id], queryFn: listGoals });
  const refresh = () => {
    void client.invalidateQueries({ queryKey: KEY });
  };
  const byId = new Map(people.map((p) => [p.id, p]));
  const settable = people.filter((p) => p.status === 'active' && canSetGoalsFor(me, p));
  const shown = (goals.data ?? []).filter((g) => div === 'all' || byId.get(g.person)?.div === div);
  return (
    <Panel
      title={t('Goals and KPIs')}
      className={className}
      action={
        settable.length > 0 && (
          <Button
            small
            aria-expanded={adding}
            onClick={() => {
              setAdding(!adding);
            }}
          >
            <Icon name={adding ? 'close' : 'plus'} size="xs" />
            {adding ? t('Cancel') : t('Add')}
          </Button>
        )
      }
    >
      {adding && (
        <GoalForm
          people={settable}
          done={() => {
            setAdding(false);
            refresh();
          }}
        />
      )}
      {goals.isError ? (
        <Nothing>{t('Goals could not be loaded.')}</Nothing>
      ) : goals.isPending ? (
        <Nothing>{t('Loading')}</Nothing>
      ) : shown.length ? (
        shown.map((g) => {
          const p = byId.get(g.person);
          return (
            <GoalRow
              key={`${g.id}:${g.current}`}
              g={g}
              name={p?.name ?? ''}
              edit={!!p && canSetGoalsFor(me, p)}
              refresh={refresh}
            />
          );
        })
      ) : (
        <Nothing>{t('No goals or KPIs yet.')}</Nothing>
      )}
    </Panel>
  );
}
