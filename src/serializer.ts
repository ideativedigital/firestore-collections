export type Serializer<DbType, AppType> = {
  isTo: (data: unknown) => data is AppType
  isFrom: (data: unknown) => data is DbType
  to: (data: AppType) => DbType
  from: (data: DbType) => AppType
}
