import type { DailyResponseMode } from "./plan";

/** A manually edited transcript is a written answer, not independent speech. */
export function dailyResponseMode(quick:boolean, answer:string, originalTranscript:string|null):DailyResponseMode{
  return quick?"quick":originalTranscript!==null&&answer===originalTranscript?"voice":"written";
}

export function speechErrorMessage(reason:string):string{
  if(reason==="not-allowed"||reason==="service-not-allowed")return "Нет доступа к микрофону. Разреши его в браузере или введи ответ вручную.";
  if(reason==="no-speech")return "Ничего не услышал. Попробуй ещё раз или напиши ответ.";
  if(reason==="audio-capture")return "Микрофон недоступен. Проверь подключение или напиши ответ.";
  if(reason==="unsupported")return "Голосовой ввод недоступен в этом браузере. Введи ответ вручную.";
  if(reason==="timeout")return "Распознавание не завершилось. Попробуй ещё раз или напиши ответ.";
  return "Распознавание не сработало. Попробуй ещё раз или напиши ответ.";
}
