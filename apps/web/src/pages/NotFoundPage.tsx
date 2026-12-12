import { Link } from "react-router";

export function NotFoundPage() {
  return (
    <div>
      <h1>ページが見つかりません</h1>
      <Link to="/">トップへ戻る</Link>
    </div>
  );
}
