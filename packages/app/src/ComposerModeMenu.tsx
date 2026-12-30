import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import {
  Bulb,
  ChevronDown,
  HandStop,
  ShieldCheck,
  ShieldExclamation,
} from "@gravity-ui/icons";
import { Button, Icon, Menu, Text } from "@gravity-ui/uikit";

type Approval = "ask" | "arbiter" | "full";
const icons = {
  plan: Bulb,
  ask: HandStop,
  arbiter: ShieldCheck,
  full: ShieldExclamation,
};

export function ComposerModeMenu({
  locale,
  approval,
  canSetApproval = true,
  arbiterEnabled,
  planAvailable = false,
  planning = false,
  disabled = false,
  context = "chat",
  onApproval,
  onPlanToggle,
}: {
  locale: Language;
  approval: Approval;
  canSetApproval?: boolean;
  arbiterEnabled: boolean;
  planAvailable?: boolean;
  planning?: boolean;
  disabled?: boolean;
  context?: "chat" | "task";
  onApproval: (approval: Approval) => void;
  onPlanToggle?: () => void;
}) {
  const ru = locale === "ru";
  const task = context === "task";
  const title = task
    ? ru
      ? "Подтверждение действий задания"
      : translate(locale, "Task action approval")
    : ru
      ? "Режим агента"
      : translate(locale, "Agent mode");
  const labels = {
    plan: ru ? "Режим плана" : translate(locale, "Plan mode"),
    ask: ru ? "Спрашивать" : translate(locale, "Ask me"),
    arbiter: ru ? "Подтверждать за меня" : translate(locale, "Approve for me"),
    full: ru ? "Полный доступ" : translate(locale, "Full access"),
  };
  const descriptions = {
    plan: ru
      ? "Составить план перед выполнением."
      : translate(locale, "Plan before acting."),
    ask: ru
      ? "Запрашивать подтверждение действий."
      : translate(locale, "Ask for approval before actions."),
    arbiter: ru
      ? "Доверить проверку действий арбитру."
      : translate(locale, "Let the arbiter review actions."),
    full: ru
      ? "Выполнять доступные действия без запроса."
      : translate(locale, "Run available actions without asking."),
  };
  const current = planning ? "plan" : approval;
  const approvals: Approval[] = arbiterEnabled
    ? ["ask", "arbiter", "full"]
    : ["ask", "full"];

  const entry = (mode: keyof typeof labels) => (
    <span className="composer-mode-entry">
      <Text as="span">{labels[mode]}</Text>
      <Text as="span" variant="caption-2" color="secondary">
        {descriptions[mode]}
      </Text>
    </span>
  );
  return (
    <Menu
      aria-label={title}
      placement={task ? "bottom-start" : "top-start"}
      disabled={disabled}
      trigger={
        <Button
          view={task ? "outlined" : "flat-secondary"}
          size="m"
          width="auto"
          className={task ? undefined : "composer-mode-trigger"}
          disabled={disabled}
          aria-label={`${title}: ${labels[current]}`}
          title={labels[current]}
        >
          <Icon data={icons[current]} size={16} />
          <span className="composer-mode-label">{labels[current]}</span>
          <Icon data={ChevronDown} size={12} />
        </Button>
      }
    >
      {planAvailable && (
        <Menu.Item
          selected={planning}
          icon={<Icon data={icons.plan} />}
          onClick={onPlanToggle}
        >
          {entry("plan")}
        </Menu.Item>
      )}
      {planAvailable && <Menu.Divider />}
      {approvals.map((mode) => (
        <Menu.Item
          key={mode}
          selected={!planning && approval === mode}
          disabled={!canSetApproval}
          theme={mode === "full" ? "danger" : "normal"}
          icon={<Icon data={icons[mode]} />}
          onClick={() => onApproval(mode)}
        >
          {entry(mode)}
        </Menu.Item>
      ))}
    </Menu>
  );
}
