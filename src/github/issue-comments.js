export function createIssueComments(client) {
  return async function getIssueComments({ owner, repo, number }) {
    const response = await client.rest.issues.listComments({
      owner,
      repo,
      issue_number: number,
      page: 1,
      per_page: 100,
    });

    return response.data.map((comment) => ({
      id: comment.id,
      author: comment.user?.login ?? null,
      body: comment.body,
      createdAt: comment.created_at,
      updatedAt: comment.updated_at,
      url: comment.html_url,
    }));
  };
}
