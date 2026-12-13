// Yêu thích và đánh dấu từ mọi module
import { Bookmark, Heart, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingBlock,
  PageHeader,
  StretchedButton,
  TabList,
} from '../components/ui'
import { useFormat, useL } from '../i18n'
import { api, useApi } from '../lib/api'

// Đổi loại yêu thích/đánh dấu thành route mở nó
export function routeFor(kind: string, ref: string): string {
  switch (kind) {
    case 'reading':
      return `/reading/${ref}`
    case 'listening':
      return `/listening/${ref}`
    case 'story':
      return `/cinema/${ref}`
    case 'grammar':
      return `/grammar/${ref}`
    case 'writing-prompt':
      return `/writing?prompt=${ref}`
    case 'speaking-prompt':
      return `/speaking?prompt=${ref}`
    case 'vocab':
      return `/vocabulary?word=${ref}`
    case 'tutor':
      return `/tutor/${ref}`
    default:
      return '/'
  }
}

const KIND_LABEL: Record<string, { en: string; vi: string }> = {
  reading: { en: 'Reading', vi: 'Bài đọc' },
  listening: { en: 'Listening', vi: 'Bài nghe' },
  story: { en: 'Interactive story', vi: 'Truyện tương tác' },
  grammar: { en: 'Grammar', vi: 'Ngữ pháp' },
  'writing-prompt': { en: 'Writing', vi: 'Bài viết' },
  'speaking-prompt': { en: 'Speaking', vi: 'Bài nói' },
  vocab: { en: 'Word', vi: 'Từ vựng' },
  tutor: { en: 'Tutor', vi: 'Gia sư' },
}

// Trang thư viện yêu thích
export function LibraryPage() {
  const L = useL()
  const f = useFormat()
  const navigate = useNavigate()
  const [tab, setTab] = useState<'favorites' | 'bookmarks'>('favorites')
  const favorites = useApi('library:favorites', undefined)
  const bookmarks = useApi('library:bookmarks', undefined)
  const kindLabel = (k: string) => (KIND_LABEL[k] ? L(KIND_LABEL[k].en, KIND_LABEL[k].vi) : k)

  return (
    <div data-testid="page-library">
      <PageHeader
        icon={<Heart />}
        title={L('Favorites', 'Yêu thích')}
        subtitle={L(
          'Everything you saved or bookmarked to come back to.',
          'Mọi thứ bạn đã lưu hoặc đánh dấu để quay lại.',
        )}
      />
      <TabList
        value={tab}
        onChange={setTab}
        className="mb-6"
        items={[
          { value: 'favorites', label: L('Favorites', 'Yêu thích'), count: favorites.data?.length },
          { value: 'bookmarks', label: L('Bookmarks', 'Đánh dấu'), count: bookmarks.data?.length },
        ]}
      />
      {tab === 'favorites' ? (
        favorites.loading && !favorites.data ? (
          <LoadingBlock />
        ) : favorites.error ? (
          <ErrorState error={favorites.error} onRetry={favorites.reload} />
        ) : !favorites.data?.length ? (
          <EmptyState
            icon={<Heart />}
            title={L('No favorites yet', 'Chưa có mục yêu thích')}
            body={L(
              'Tap the heart on any lesson, story or track.',
              'Nhấn biểu tượng trái tim trên bài học, truyện hay bài nghe bất kỳ.',
            )}
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button variant="primary" onClick={() => navigate('/listening')}>
                  {L('Find a track', 'Tìm bài nghe')}
                </Button>
                <Button onClick={() => navigate('/reading')}>{L('Find a passage', 'Tìm bài đọc')}</Button>
              </div>
            }
          />
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {favorites.data.map((fav) => (
              <Card key={fav.id} interactive className="relative flex items-center gap-3" padding="sm">
                <Heart className="size-4 shrink-0 fill-danger text-danger" />
                <div className="min-w-0 flex-1">
                  <StretchedButton
                    onClick={() => navigate(routeFor(fav.kind, fav.ref))}
                    className="block w-full truncate font-medium"
                  >
                    {fav.title}
                  </StretchedButton>
                  <div className="text-caption text-muted">
                    {kindLabel(fav.kind)} · {f.date(fav.createdAt)}
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  className="relative z-10"
                  aria-label={L('Remove', 'Bỏ')}
                  onClick={async () => {
                    await api('library:toggleFavorite', { kind: fav.kind, ref: fav.ref, title: fav.title })
                    void favorites.reload()
                  }}
                >
                  <Trash2 className="size-4" />
                </Button>
              </Card>
            ))}
          </div>
        )
      ) : bookmarks.loading && !bookmarks.data ? (
        <LoadingBlock />
      ) : bookmarks.error ? (
        <ErrorState error={bookmarks.error} onRetry={bookmarks.reload} />
      ) : !bookmarks.data?.length ? (
        <EmptyState
          icon={<Bookmark />}
          title={L('No bookmarks yet', 'Chưa có đánh dấu')}
          body={L(
            'Bookmark a passage or scene to continue later.',
            'Đánh dấu một đoạn đọc hoặc cảnh truyện để học tiếp sau.',
          )}
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="primary" onClick={() => navigate('/reading')}>
                {L('Find a passage', 'Tìm bài đọc')}
              </Button>
              <Button onClick={() => navigate('/cinema')}>{L('Interactive stories', 'Truyện tương tác')}</Button>
            </div>
          }
        />
      ) : (
        <div className="space-y-3">
          {bookmarks.data.map((b) => (
            <Card key={b.id} interactive className="relative flex items-start gap-3" padding="sm">
              <Bookmark className="mt-0.5 size-4 shrink-0 text-accent" />
              <div className="min-w-0 flex-1">
                <StretchedButton onClick={() => navigate(routeFor(b.kind, b.ref))} className="block w-full font-medium">
                  {b.title}
                </StretchedButton>
                {b.note && <p className="mt-1 text-body text-muted">{b.note}</p>}
                <div className="mt-1 text-caption text-faint">
                  {kindLabel(b.kind)} · {f.date(b.createdAt)}
                </div>
              </div>
              <Button
                size="sm"
                variant="ghost"
                className="relative z-10"
                aria-label={L('Delete', 'Xóa')}
                onClick={async () => {
                  await api('library:removeBookmark', { id: b.id })
                  void bookmarks.reload()
                }}
              >
                <Trash2 className="size-4" />
              </Button>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
