import { useState } from 'react';
import {
  Alert,
  Button,
  Empty,
  Grid,
  Input,
  message,
  Modal,
  Popconfirm,
  Progress,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';

import { CopyOutlined, DeleteOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons';
import { useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '../../../services/api/queryKeys';
import { loadScreening } from '../../../services/screeningApi';
import { COLORS } from '../../../theme/colors';
import type { ScreeningApiRecord, ScreeningListItem } from '../../../types/screening';
import { getErrorMessage } from '../../../utils/errors';
import { formatLocalDateTime, getWordCount } from '../../../utils/screeningValidation';
import { useScreeningMutations, useScreenings } from '../hooks/useScreenings';

const { Text, Title } = Typography;
const PAGE_SIZE = 25;

interface ScreeningsListProps {
  onOpen: (screeningId: string) => void;
  onNewScreening: () => void;
  onDeleted: (screeningId: string) => void;
  canEdit: boolean;
}

export default function ScreeningsList({
  onOpen,
  onNewScreening,
  onDeleted,
  canEdit,
}: ScreeningsListProps) {
  const [page, setPage] = useState(1);
  const { md } = Grid.useBreakpoint();
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [editingScreening, setEditingScreening] = useState<ScreeningApiRecord | null>(null);
  const [editingName, setEditingName] = useState('');
  const [editingJobDescription, setEditingJobDescription] = useState('');
  const [loadingEditId, setLoadingEditId] = useState<string | null>(null);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const [messageApi, contextHolder] = message.useMessage();
  const {
    data,
    isFetching: loading,
    error: listError,
    refetch: refetchScreenings,
  } = useScreenings((page - 1) * PAGE_SIZE, PAGE_SIZE, search);
  const { duplicateMutation, updateMutation, deleteMutation } = useScreeningMutations();
  const items = data?.screenings ?? [];
  const total = data?.total ?? 0;

  const openEditor = async (screeningId: string) => {
    setLoadingEditId(screeningId);
    try {
      const screening = await queryClient.fetchQuery({
        queryKey: queryKeys.screenings.detail(screeningId),
        queryFn: () => loadScreening(screeningId),
      });
      setEditingScreening(screening);
      setEditingName(screening.name);
      setEditingJobDescription(screening.job_description_text);
    } catch (cause: unknown) {
      messageApi.error(getErrorMessage(cause, 'Could not load this screening for editing.'));
    } finally {
      setLoadingEditId(null);
    }
  };

  const saveEdit = async () => {
    if (!editingScreening) return;
    setSavingEdit(true);
    try {
      await updateMutation.mutateAsync({
        screeningId: editingScreening.id,
        changes: {
          name: editingName.trim(),
          job_description_text: editingJobDescription,
          criteria: editingScreening.criteria,
        },
      });
      setEditingScreening(null);
    } catch (cause: unknown) {
      messageApi.error(getErrorMessage(cause, 'Could not update this screening.'));
    } finally {
      setSavingEdit(false);
    }
  };

  const duplicateScreening = async (screeningId: string) => {
    setDuplicatingId(screeningId);
    try {
      const screening = await queryClient.fetchQuery({
        queryKey: queryKeys.screenings.detail(screeningId),
        queryFn: () => loadScreening(screeningId),
      });
      await duplicateMutation.mutateAsync(screening);
      setPage(1);
      messageApi.success('Screening duplicated. Upload candidates to start a new screening.');
    } catch (cause: unknown) {
      messageApi.error(getErrorMessage(cause, 'Could not duplicate this screening.'));
    } finally {
      setDuplicatingId(null);
    }
  };

  const removeScreening = async (screeningId: string) => {
    setDeletingId(screeningId);
    try {
      await deleteMutation.mutateAsync(screeningId);
      onDeleted(screeningId);
      if (items.length === 1 && page > 1) setPage((current) => current - 1);
    } catch (cause: unknown) {
      messageApi.error(getErrorMessage(cause, 'Could not delete this screening.'));
    } finally {
      setDeletingId(null);
    }
  };

  const columns: ColumnsType<ScreeningListItem> = [
    {
      title: 'Screening',
      key: 'job',
      render: (_, screening) => (
        <div className="screening-list-job">
          <div className="screening-list-title">
            <button
              type="button"
              className="screening-name-button"
              onClick={(event) => {
                event.stopPropagation();
                onOpen(screening.id);
              }}
            >
              {screening.name}
            </button>
            {screening.archived_at && (
              <Tag className="screening-archive-tag" color={COLORS.primary}>
                Archived
              </Tag>
            )}
          </div>
          <div className="screening-list-compact-meta">
            <span>
              {screening.resume_count
                ? `${screening.completed_count} of ${screening.resume_count} ranked`
                : 'No candidates'}
              {screening.average_score !== null && ` · Avg. ${screening.average_score}`}
            </span>
            <span>{formatLocalDateTime(screening.created_at)}</span>
          </div>
        </div>
      ),
    },
    {
      title: 'Created',
      dataIndex: 'created_at',
      key: 'created_at',
      width: 180,
      responsive: ['md'],
      render: (value: string) => formatLocalDateTime(value),
    },
    {
      title: 'Candidates',
      dataIndex: 'resume_count',
      key: 'resume_count',
      width: 110,
      responsive: ['md'],
      render: (count: number) => <Tag className="screening-count-tag">{count}</Tag>,
    },
    {
      title: 'Progress',
      key: 'progress',
      width: 160,
      responsive: ['md'],
      render: (_, screening) => {
        if (!screening.resume_count) return <Text type="secondary">No candidates</Text>;
        const percent = Math.round((screening.completed_count / screening.resume_count) * 100);
        const statusCounts = [
          screening.active_count > 0 && `${screening.active_count} active`,
          screening.failed_count > 0 && `${screening.failed_count} failed`,
          screening.stopped_count > 0 && `${screening.stopped_count} stopped`,
        ].filter(Boolean);
        return (
          <div className="screening-list-progress">
            <div className="screening-progress-label">
              <Text strong>{percent}%</Text>
              <Text type="secondary">
                {screening.completed_count}/{screening.resume_count} ranked
              </Text>
            </div>
            <Progress
              percent={percent}
              showInfo={false}
              size="small"
              status={screening.failed_count ? 'exception' : undefined}
            />
            {statusCounts.length > 0 && (
              <Text className="screening-progress-meta" type="secondary">
                {statusCounts.join(' · ')}
              </Text>
            )}
          </div>
        );
      },
    },
    {
      title: 'Avg. score',
      dataIndex: 'average_score',
      key: 'average_score',
      width: 105,
      responsive: ['md'],
      render: (score: number | null) =>
        score === null ? (
          <Text type="secondary">—</Text>
        ) : (
          <div className="screening-average-score">
            <Progress type="circle" percent={score} size={34} format={() => String(score)} />
          </div>
        ),
    },
    {
      title: 'Actions',
      key: 'action',
      width: 136,
      hidden: !canEdit,
      align: 'right',
      render: (_, screening) =>
        canEdit ? (
          <div className="screening-row-actions">
            <Button
              type="text"
              icon={<CopyOutlined />}
              title="Duplicate screening"
              aria-label="Duplicate screening"
              loading={duplicatingId === screening.id}
              onClick={(event) => {
                event.stopPropagation();
                void duplicateScreening(screening.id);
              }}
            />
            {!screening.archived_at && (
              <Button
                type="text"
                icon={<EditOutlined />}
                title="Edit screening"
                aria-label="Edit screening"
                loading={loadingEditId === screening.id}
                onClick={(event) => {
                  event.stopPropagation();
                  void openEditor(screening.id);
                }}
              />
            )}
            <Popconfirm
              title="Delete this screening?"
              description="Uploaded resumes, results, and the job description file will be deleted."
              okText="Delete screening"
              cancelText="Cancel"
              okButtonProps={{ danger: true, loading: deletingId === screening.id }}
              onPopupClick={(event) => event.stopPropagation()}
              onConfirm={() => removeScreening(screening.id)}
            >
              <Button
                type="text"
                danger
                icon={<DeleteOutlined />}
                title="Delete screening"
                aria-label="Delete screening"
                loading={deletingId === screening.id}
                onClick={(event) => event.stopPropagation()}
              />
            </Popconfirm>
          </div>
        ) : null,
    },
  ];

  const clearSearch = () => {
    setSearchInput('');
    setSearch('');
    setPage(1);
  };

  return (
    <section className="screenings-list">
      {contextHolder}
      <header className="screenings-list-heading">
        <div>
          <Title level={1}>Screenings</Title>
          <Text type="secondary">
            Track screening progress and open a role to review candidates.
          </Text>
        </div>
        {canEdit && (
          <Button type="primary" icon={<PlusOutlined />} onClick={onNewScreening}>
            New screening
          </Button>
        )}
      </header>

      <div className="screenings-list-content">
        {listError && (
          <Alert
            className="screenings-load-error"
            type="error"
            showIcon
            title={getErrorMessage(listError, 'Could not load screenings.')}
            action={
              <Button type="link" loading={loading} onClick={() => void refetchScreenings()}>
                Retry
              </Button>
            }
          />
        )}

        <div className="screenings-list-toolbar">
          <Text strong role="status">
            {loading && search
              ? 'Searching screenings…'
              : data
                ? `${total} ${total === 1 ? 'screening' : 'screenings'}`
                : 'Screening history'}
          </Text>
          <div className="screenings-search-controls">
            <Input.Search
              className="screenings-search"
              aria-label="Search screening names"
              placeholder="Search screening names"
              allowClear
              value={searchInput}
              onChange={(event) => {
                const { value } = event.target;
                setSearchInput(value);
                if (!value.trim()) clearSearch();
              }}
              onSearch={(value) => {
                setPage(1);
                setSearch(value);
              }}
            />
            {search && <Button onClick={clearSearch}>Clear search</Button>}
          </div>
        </div>

        <Table
          className="screenings-table"
          rowKey="id"
          columns={columns}
          dataSource={items}
          loading={loading}
          onRow={(screening) => ({
            className: `screening-row-clickable${screening.archived_at ? ' screening-row-archived' : ''}`,
            onClick: () => onOpen(screening.id),
          })}
          pagination={{
            current: page,
            pageSize: PAGE_SIZE,
            total,
            showSizeChanger: false,
            responsive: true,
            onChange: (nextPage) => {
              setPage(nextPage);
            },
          }}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={
                  listError
                    ? 'Screening history is unavailable.'
                    : search
                      ? 'No screenings match this search.'
                      : 'No screenings yet'
                }
              >
                {!listError && !search && canEdit && (
                  <Button onClick={onNewScreening}>Create your first screening</Button>
                )}
              </Empty>
            ),
          }}
          scroll={md ? { x: 850 } : undefined}
        />
      </div>
      <Modal
        title="Edit screening"
        open={editingScreening !== null}
        confirmLoading={savingEdit}
        okText="Save and rerank"
        okButtonProps={{
          disabled: editingName.trim().length < 2 || getWordCount(editingJobDescription) < 20,
        }}
        onCancel={() => setEditingScreening(null)}
        onOk={saveEdit}
      >
        <label htmlFor="edit-screening-name">Screening name</label>
        <Input
          className="screening-edit-name"
          id="edit-screening-name"
          maxLength={160}
          value={editingName}
          onChange={(event) => setEditingName(event.target.value)}
        />
        <Text type="secondary">
          Updating the job description clears previous scores and queues candidates for evaluation
          again. Optional preferences are preserved.
        </Text>
        <Input.TextArea
          className="screening-edit-description"
          aria-label="Job description"
          rows={10}
          maxLength={10_000}
          showCount
          value={editingJobDescription}
          onChange={(event) => setEditingJobDescription(event.target.value)}
        />
        <Text type={getWordCount(editingJobDescription) < 20 ? 'danger' : 'secondary'}>
          {getWordCount(editingJobDescription)} of at least 20 words
        </Text>
      </Modal>
    </section>
  );
}
