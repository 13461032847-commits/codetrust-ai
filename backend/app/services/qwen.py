from langchain_core.output_parsers import PydanticOutputParser
from langchain_core.prompts import ChatPromptTemplate
from langchain_openai import ChatOpenAI

from ..config import Settings
from ..models import LLMAnalysis
from ..prompts import ANALYSIS_TEMPLATE, SYSTEM_PROMPT


class QwenService:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.parser = PydanticOutputParser(pydantic_object=LLMAnalysis)

    def _model(self) -> ChatOpenAI:
        if not self.settings.dashscope_api_key:
            raise RuntimeError("DASHSCOPE_API_KEY is not configured")
        return ChatOpenAI(
            api_key=self.settings.dashscope_api_key,
            base_url=self.settings.dashscope_base_url,
            model=self.settings.qwen_chat_model,
            temperature=self.settings.qwen_temperature,
            max_retries=2,
            timeout=90,
        )

    async def analyze(self, variables: dict[str, str]) -> LLMAnalysis:
        prompt = ChatPromptTemplate.from_messages(
            [("system", SYSTEM_PROMPT), ("human", ANALYSIS_TEMPLATE)]
        ).partial(format_instructions=self.parser.get_format_instructions())
        chain = prompt | self._model() | self.parser
        return await chain.ainvoke(variables)
