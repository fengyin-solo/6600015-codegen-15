defmodule Scheduler.TaskManager do
  use GenServer

  defmodule Task do
    defstruct [
      :id, :name, :status, :node, :assignee, :created_at,
      :started_at, :completed_at, :archived_at,
      :retries, :max_retries, :duration, :logs, :is_archived
    ]
  end

  @assignees ["张三", "李四", "王五", "赵六", "钱七"]

  # Client API
  def start_link(_opts) do
    GenServer.start_link(__MODULE__, %{}, name: __MODULE__)
  end

  def list_tasks, do: GenServer.call(__MODULE__, :list_tasks)
  def list_archived_tasks, do: GenServer.call(__MODULE__, :list_archived_tasks)

  def add_task(name), do: add_task(name, nil)
  def add_task(name, assignee) do
    GenServer.call(__MODULE__, {:add_task, name, assignee})
  end

  def retry_task(id), do: GenServer.call(__MODULE__, {:retry_task, id})
  def cancel_task(id), do: GenServer.call(__MODULE__, {:cancel_task, id})

  def archive_task(id), do: GenServer.call(__MODULE__, {:archive_task, id})
  def unarchive_task(id), do: GenServer.call(__MODULE__, {:unarchive_task, id})
  def archive_completed_tasks, do: GenServer.call(__MODULE__, :archive_completed_tasks)

  def filter_archived_tasks(filters), do: GenServer.call(__MODULE__, {:filter_archived_tasks, filters})

  def get_stats, do: GenServer.call(__MODULE__, :get_stats)
  def get_assignees, do: @assignees

  # Server callbacks
  @impl true
  def init(_) do
    tasks = for i <- 1..8 do
      name = Enum.at(~w[data_sync email_batch report_gen cache_warm log_rotate db_backup index_rebuild health_check], rem(i - 1, 8))
      status = Enum.at(~w[pending running success failed]a, :rand.uniform(4) - 1)
      assignee = Enum.random(@assignees)
      now = DateTime.utc_now()
      started_at = if status != :pending, do: DateTime.add(now, -:rand.uniform(300), :second), else: nil
      completed_at = if status in [:success, :failed], do: DateTime.add(now, -:rand.uniform(60), :second), else: nil
      duration = if status == :success, do: 1000 + :rand.uniform(30000), else: nil

      %Task{
        id: "task-#{1000 + i}",
        name: name,
        status: status,
        node: "worker-#{:rand.uniform(4)}",
        assignee: assignee,
        created_at: DateTime.add(now, -:rand.uniform(600), :second),
        started_at: started_at,
        completed_at: completed_at,
        retries: if(status == :failed, do: :rand.uniform(3) - 1, else: 0),
        max_retries: 3,
        duration: duration,
        logs: ["[INFO] Task #{name} started", "[INFO] Processing on worker-#{:rand.uniform(4)}"],
        is_archived: false
      }
    end

    archived_tasks = for i <- 1..30 do
      names = ~w[data_sync email_batch report_gen cache_warm log_rotate db_backup index_rebuild health_check data_migration user_import bill_export system_cleanup]
      name = Enum.at(names, rem(i - 1, length(names)))
      status = Enum.at(~w[success failed]a, :rand.uniform(2) - 1)
      assignee = Enum.random(@assignees)
      days_ago = :rand.uniform(90)
      created_at = DateTime.add(DateTime.utc_now(), -(days_ago * 86400 + :rand.uniform(86400)), :second)
      duration = 1000 + :rand.uniform(120000)
      started_at = DateTime.add(created_at, :rand.uniform(300), :second)
      completed_at = DateTime.add(started_at, div(duration, 1000), :second)
      archived_at = DateTime.add(completed_at, 3600, :second)

      %Task{
        id: "task-archived-#{9000 + i}",
        name: name,
        status: status,
        node: "worker-#{:rand.uniform(4)}",
        assignee: assignee,
        created_at: created_at,
        started_at: started_at,
        completed_at: completed_at,
        archived_at: archived_at,
        retries: if(status == :failed, do: :rand.uniform(3) - 1, else: 0),
        max_retries: 3,
        duration: duration,
        logs: [
          "[INFO] Task #{name} started",
          "[INFO] Processing on worker-#{:rand.uniform(4)}",
          if(status == :success, do: "[INFO] Task completed successfully", else: "[ERROR] Task failed with timeout")
        ],
        is_archived: true
      }
    end

    {:ok, %{tasks: tasks, archived_tasks: archived_tasks, counter: 1009}}
  end

  @impl true
  def handle_call(:list_tasks, _from, state) do
    {:reply, state.tasks, state}
  end

  @impl true
  def handle_call(:list_archived_tasks, _from, state) do
    {:reply, state.archived_tasks, state}
  end

  @impl true
  def handle_call({:add_task, name, assignee}, _from, state) do
    counter = state.counter + 1
    task = %Task{
      id: "task-#{counter}",
      name: name,
      status: :pending,
      node: "worker-#{:rand.uniform(4)}",
      assignee: assignee || Enum.random(@assignees),
      created_at: DateTime.utc_now(),
      retries: 0,
      max_retries: 3,
      logs: ["[INFO] Task #{name} queued"],
      is_archived: false
    }
    {:reply, task, %{state | tasks: [task | state.tasks], counter: counter}}
  end

  @impl true
  def handle_call({:retry_task, id}, _from, state) do
    tasks = Enum.map(state.tasks, fn
      %{id: ^id} = t -> %{t | status: :pending, retries: t.retries + 1, logs: t.logs ++ ["[INFO] Retrying..."]}
      t -> t
    end)
    {:reply, :ok, %{state | tasks: tasks}}
  end

  @impl true
  def handle_call({:cancel_task, id}, _from, state) do
    tasks = Enum.map(state.tasks, fn
      %{id: ^id} = t -> %{t | status: :failed, logs: t.logs ++ ["[WARN] Cancelled"]}
      t -> t
    end)
    {:reply, :ok, %{state | tasks: tasks}}
  end

  @impl true
  def handle_call({:archive_task, id}, _from, state) do
    case Enum.find(state.tasks, & &1.id == id) do
      nil ->
        {:reply, {:error, :not_found}, state}
      task ->
        now = DateTime.utc_now()
        archived_task = %{task |
          is_archived: true,
          archived_at: now,
          completed_at: task.completed_at || now
        }
        tasks = Enum.reject(state.tasks, & &1.id == id)
        archived_tasks = [archived_task | state.archived_tasks]
        {:reply, :ok, %{state | tasks: tasks, archived_tasks: archived_tasks}}
    end
  end

  @impl true
  def handle_call({:unarchive_task, id}, _from, state) do
    case Enum.find(state.archived_tasks, & &1.id == id) do
      nil ->
        {:reply, {:error, :not_found}, state}
      task ->
        unarchived_task = %{task | is_archived: false, archived_at: nil}
        archived_tasks = Enum.reject(state.archived_tasks, & &1.id == id)
        tasks = [unarchived_task | state.tasks]
        {:reply, :ok, %{state | tasks: tasks, archived_tasks: archived_tasks}}
    end
  end

  @impl true
  def handle_call(:archive_completed_tasks, _from, state) do
    completed = Enum.filter(state.tasks, & &1.status in [:success, :failed])
    now = DateTime.utc_now()

    newly_archived = Enum.map(completed, fn t ->
      %{t | is_archived: true, archived_at: now, completed_at: t.completed_at || now}
    end)

    remaining_tasks = Enum.reject(state.tasks, & &1.status in [:success, :failed])
    archived_tasks = newly_archived ++ state.archived_tasks

    {:reply, length(completed), %{state | tasks: remaining_tasks, archived_tasks: archived_tasks}}
  end

  @impl true
  def handle_call({:filter_archived_tasks, filters}, _from, state) do
    result = Enum.filter(state.archived_tasks, fn task ->
      keyword = Map.get(filters, :keyword)
      assignee = Map.get(filters, :assignee)
      result = Map.get(filters, :result)
      start_time = Map.get(filters, :start_time)
      end_time = Map.get(filters, :end_time)

      match_keyword = is_nil(keyword) or String.contains?(String.downcase(task.name), String.downcase(keyword)) or String.contains?(String.downcase(task.id), String.downcase(keyword))
      match_assignee = is_nil(assignee) or task.assignee == assignee
      match_result = is_nil(result) or result == :all or task.status == result
      match_start = is_nil(start_time) or DateTime.compare(task.created_at, start_time) != :lt
      match_end = is_nil(end_time) or DateTime.compare(task.created_at, end_time) != :gt

      match_keyword and match_assignee and match_result and match_start and match_end
    end)

    {:reply, result, state}
  end

  @impl true
  def handle_call(:get_stats, _from, state) do
    stats = %{
      total: length(state.tasks),
      running: Enum.count(state.tasks, & &1.status == :running),
      success: Enum.count(state.tasks, & &1.status == :success),
      failed: Enum.count(state.tasks, & &1.status == :failed),
      archived: length(state.archived_tasks)
    }
    {:reply, stats, state}
  end
end
